-- Kiki Creator Class: editor materi Mentor langsung ke kurikulum resmi.
-- Jalankan sekali di Supabase SQL Editor (role postgres), SEBELUM deploy file TSX.
-- Tidak menghapus tabel atau data pengajuan lama. Status draft/published tetap berlaku.
begin;

-- Gagalkan migrasi sebelum alur lama ditutup jika skema server berbeda.
do $$
declare v_check record;
begin
  for v_check in
    select * from (values
      ('user_roles','user_id,role'),
      ('course_task_mentors','course_id,mentor_user_id'),
      ('course_sections','id,course_id,title,description,position,created_at'),
      ('lessons','id,section_id,title,content,video_provider,video_url,resource_path,duration_minutes,is_preview,status,position,created_at,updated_at'),
      ('lesson_contents','id,lesson_id,title,content_type,body,media_url,resource_path,link_url,link_label,settings,position,status,created_at,updated_at'),
      ('mentor_chapter_drafts','id,course_id,mentor_user_id,section_id,title,payload,status,is_deleted,updated_at'),
      ('course_tasks','section_id,anchor_lesson_id'),
      ('course_lesson_progress','lesson_id')
    ) as x(table_name,columns)
  loop
    if exists (
      select 1 from unnest(string_to_array(v_check.columns,',')) as required(column_name)
      where not exists (
        select 1 from information_schema.columns c where c.table_schema='public'
        and c.table_name=v_check.table_name and c.column_name=required.column_name
      )
    ) then
      raise exception 'Skema tabel % berbeda dari versi yang didukung. Migrasi dibatalkan.',v_check.table_name;
    end if;
  end loop;
end;
$$;

-- Penugasan kelas diperiksa di database, bukan berdasarkan daftar kelas dari browser.
create or replace function public.mentor_can_manage_material(p_course_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select auth.uid() is not null
    and p_course_id is not null
    and exists (select 1 from public.user_roles r
      where r.user_id = auth.uid() and r.role::text = 'instructor')
    and exists (select 1 from public.course_task_mentors m
      where m.mentor_user_id = auth.uid() and m.course_id = p_course_id);
$$;
revoke all on function public.mentor_can_manage_material(uuid) from public, anon;
grant execute on function public.mentor_can_manage_material(uuid) to authenticated;

-- Ledger pemulihan: draft lama tidak ditimpa/dihapus, dan hanya dapat disalin sekali.
create table if not exists public.mentor_material_legacy_restores (
  draft_id uuid primary key,
  course_id uuid not null,
  mentor_user_id uuid not null,
  restored_section_id uuid not null,
  restored_at timestamptz not null default now()
);
alter table public.mentor_material_legacy_restores enable row level security;
revoke all on table public.mentor_material_legacy_restores from public, anon, authenticated;

-- Satu pembacaan konsisten untuk editor Mentor. Semua sumber sama dengan Admin.
create or replace function public.mentor_material_read(p_course_id uuid)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not public.mentor_can_manage_material(p_course_id) then
    raise exception 'Akses ditolak: Mentor tidak ditugaskan pada kelas tersebut.' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'sections', coalesce((select jsonb_agg(to_jsonb(s) order by s.position, s.id)
      from public.course_sections s where s.course_id = p_course_id), '[]'::jsonb),
    'lessons', coalesce((select jsonb_agg(to_jsonb(l) order by l.position, l.id)
      from public.lessons l join public.course_sections s on s.id = l.section_id
      where s.course_id = p_course_id), '[]'::jsonb),
    'contents', coalesce((select jsonb_agg(to_jsonb(c) order by c.position, c.id)
      from public.lesson_contents c join public.lessons l on l.id = c.lesson_id
      join public.course_sections s on s.id = l.section_id
      where s.course_id = p_course_id), '[]'::jsonb),
    'legacy_drafts', coalesce((select jsonb_agg(jsonb_build_object(
       'id', d.id, 'title', coalesce(d.title, 'Bab lama'), 'updated_at', d.updated_at
      ) order by d.updated_at desc)
      from public.mentor_chapter_drafts d
      where d.course_id = p_course_id and d.mentor_user_id = auth.uid()
        and d.status::text in ('draft', 'pending', 'revision_requested')
        and not coalesce(d.is_deleted, false)
        and not exists (select 1 from public.mentor_material_legacy_restores r where r.draft_id = d.id)), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.mentor_material_read(uuid) from public, anon;
grant execute on function public.mentor_material_read(uuid) to authenticated;

-- Batasi path file baru pada kelas yang sedang dikelola. Path lama yang tidak
-- berubah tetap dipertahankan (kompatibilitas dengan materi yang sudah ada).
create or replace function public.mentor_material_valid_resource(p_course_id uuid, p_path text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select p_path is null
    or p_path ~* '^https?://[^[:space:]]+$'
    or (
      split_part(p_path, '/', 1) = 'courses'
      and split_part(p_path, '/', 2) = p_course_id::text
      and split_part(p_path, '/', 3) = 'lessons'
      and split_part(p_path, '/', 4) ~ '^[0-9a-fA-F-]{36}$'
      and split_part(p_path, '/', 5) <> ''
      and p_path !~ '(^|/)\.\.(/|$)'
      and exists (select 1 from storage.objects o where o.bucket_id = 'learning-resources' and o.name = p_path)
    );
$$;
revoke all on function public.mentor_material_valid_resource(uuid,text) from public, anon, authenticated;

-- RPC atomik. Tidak memberikan akses ke semua tabel/kolom melalui RLS,
-- dan tidak menjalankan service-role key di browser.
create or replace function public.mentor_material_write(
  p_course_id uuid,
  p_action text,
  p_data jsonb,
  p_expected jsonb default null
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_target uuid;
  v_section public.course_sections%rowtype;
  v_old_section public.course_sections%rowtype;
  v_lesson public.lessons%rowtype;
  v_old_lesson public.lessons%rowtype;
  v_content public.lesson_contents%rowtype;
  v_old_content public.lesson_contents%rowtype;
  v_draft public.mentor_chapter_drafts%rowtype;
  v_lesson_json jsonb;
  v_content_json jsonb;
  v_new_section uuid;
  v_new_lesson uuid;
  v_position integer;
  v_other_position integer;
  v_temp integer;
  v_lesson_position integer;
  v_content_position integer;
begin
  if not public.mentor_can_manage_material(p_course_id) then
    raise exception 'Akses ditolak: Mentor tidak ditugaskan pada kelas tersebut.' using errcode = '42501';
  end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' or p_data->>'id' is null then
    raise exception 'Data materi tidak valid.';
  end if;
  v_id := (p_data->>'id')::uuid;

  -- Serialisasi perubahan Mentor pada satu kelas, termasuk pergeseran posisi.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('kcc-material:' || p_course_id::text, 0));
  -- Tahan penugasan hingga transaksi berakhir untuk mencegah perubahan akses bersamaan.
  perform 1 from public.course_task_mentors m
    where m.mentor_user_id=auth.uid() and m.course_id=p_course_id for key share;
  if not found or not public.mentor_can_manage_material(p_course_id) then
    raise exception 'Akses kelas telah berubah. Muat ulang halaman.' using errcode = '42501';
  end if;

  if p_action = 'save_section' then
    select * into v_section from jsonb_populate_record(null::public.course_sections, p_data);
    if v_section.course_id is distinct from p_course_id or nullif(btrim(v_section.title), '') is null then
      raise exception 'Bab tidak valid atau bukan milik kelas ini.';
    end if;
    select * into v_old_section from public.course_sections where id = v_id for update;
    if found then
      if v_old_section.course_id <> p_course_id then raise exception 'Bab tidak ditemukan di kelas ini.' using errcode = '42501'; end if;
      if to_jsonb(v_old_section) is distinct from p_expected then raise exception 'Bab telah berubah. Muat ulang sebelum menyimpan.'; end if;
      update public.course_sections set title = v_section.title, description = v_section.description where id = v_id and course_id = p_course_id;
    else
      if p_expected is not null then raise exception 'Bab sudah dihapus. Muat ulang halaman.'; end if;
      select coalesce(max(position), -1) + 1 into v_position from public.course_sections where course_id = p_course_id;
      insert into public.course_sections(id, course_id, title, description, position, created_at)
      values(v_id, p_course_id, v_section.title, v_section.description, v_position, now());
    end if;

  elsif p_action = 'save_lesson' then
    select * into v_lesson from jsonb_populate_record(null::public.lessons, p_data);
    if nullif(btrim(v_lesson.title), '') is null or v_lesson.status is null
       or v_lesson.status::text not in ('draft','published')
       or coalesce(v_lesson.duration_minutes,0) < 0
       or not exists (select 1 from public.course_sections s where s.id = v_lesson.section_id and s.course_id = p_course_id) then
      raise exception 'Materi tidak valid atau Bab bukan milik kelas ini.';
    end if;
    select * into v_old_lesson from public.lessons where id = v_id for update;
    if found then
      if v_old_lesson.section_id is distinct from v_lesson.section_id then raise exception 'Materi tidak ditemukan di Bab ini.' using errcode = '42501'; end if;
      if to_jsonb(v_old_lesson) is distinct from p_expected then raise exception 'Materi telah berubah. Muat ulang sebelum menyimpan.'; end if;
      if v_lesson.resource_path is distinct from v_old_lesson.resource_path and not public.mentor_material_valid_resource(p_course_id,v_lesson.resource_path) then
        raise exception 'File materi tidak berada di kelas ini.';
      end if;
      if v_lesson.video_url is distinct from v_old_lesson.video_url and v_lesson.video_url is not null and v_lesson.video_url !~* '^https?://[^[:space:]]+$' then raise exception 'Gunakan URL HTTP/HTTPS yang valid.'; end if;
      update public.lessons set title = v_lesson.title, content = v_lesson.content, video_provider = v_lesson.video_provider,
        video_url = v_lesson.video_url, resource_path = v_lesson.resource_path, duration_minutes = v_lesson.duration_minutes,
        is_preview = v_lesson.is_preview, status = v_lesson.status, updated_at = now()
      where id = v_id and section_id = v_lesson.section_id;
    else
      if p_expected is not null then raise exception 'Materi sudah dihapus. Muat ulang halaman.'; end if;
      if not public.mentor_material_valid_resource(p_course_id,v_lesson.resource_path) then raise exception 'File materi tidak berada di kelas ini.'; end if;
      if v_lesson.video_url is not null and v_lesson.video_url !~* '^https?://[^[:space:]]+$' then raise exception 'Gunakan URL HTTP/HTTPS yang valid.'; end if;
      select coalesce(max(position),-1)+1 into v_position from public.lessons where section_id = v_lesson.section_id;
      insert into public.lessons(id,section_id,title,content,video_provider,video_url,resource_path,duration_minutes,is_preview,status,position,created_at,updated_at)
      values(v_id,v_lesson.section_id,v_lesson.title,v_lesson.content,v_lesson.video_provider,v_lesson.video_url,
        v_lesson.resource_path,v_lesson.duration_minutes,v_lesson.is_preview,v_lesson.status,v_position,now(),now());
    end if;

  elsif p_action = 'save_content' then
    select * into v_content from jsonb_populate_record(null::public.lesson_contents,p_data);
    if nullif(btrim(v_content.title),'') is null or v_content.status is null
       or v_content.status::text not in ('draft','published')
       or v_content.content_type is null
       or v_content.content_type::text not in ('text','tiktok','youtube','image','pdf','audio','link','callout')
       or not exists (select 1 from public.lessons l join public.course_sections s on s.id=l.section_id
         where l.id=v_content.lesson_id and s.course_id=p_course_id) then
      raise exception 'Mini Materi tidak valid atau bukan milik kelas ini.';
    end if;
    select * into v_old_content from public.lesson_contents where id=v_id for update;
    if found then
      if v_old_content.lesson_id is distinct from v_content.lesson_id then raise exception 'Mini Materi bukan milik materi ini.' using errcode='42501'; end if;
      if to_jsonb(v_old_content) is distinct from p_expected then raise exception 'Mini Materi telah berubah. Muat ulang sebelum menyimpan.'; end if;
      if v_content.resource_path is distinct from v_old_content.resource_path and not public.mentor_material_valid_resource(p_course_id,v_content.resource_path) then raise exception 'File Mini Materi tidak berada di kelas ini.'; end if;
      if (v_content.media_url is distinct from v_old_content.media_url and v_content.media_url is not null and v_content.media_url !~* '^https?://[^[:space:]]+$')
         or (v_content.link_url is distinct from v_old_content.link_url and v_content.link_url is not null and v_content.link_url !~* '^https?://[^[:space:]]+$') then raise exception 'Gunakan URL HTTP/HTTPS yang valid.'; end if;
      update public.lesson_contents set title=v_content.title, content_type=v_content.content_type,
        body=v_content.body,media_url=v_content.media_url,resource_path=v_content.resource_path,
        link_url=v_content.link_url,link_label=v_content.link_label,settings=v_content.settings,
        status=v_content.status,updated_at=now()
      where id=v_id and lesson_id=v_content.lesson_id;
    else
      if p_expected is not null then raise exception 'Mini Materi sudah dihapus. Muat ulang halaman.'; end if;
      if not public.mentor_material_valid_resource(p_course_id,v_content.resource_path) then raise exception 'File Mini Materi tidak berada di kelas ini.'; end if;
      if (v_content.media_url is not null and v_content.media_url !~* '^https?://[^[:space:]]+$')
         or (v_content.link_url is not null and v_content.link_url !~* '^https?://[^[:space:]]+$') then raise exception 'Gunakan URL HTTP/HTTPS yang valid.'; end if;
      select coalesce(max(position),-1)+1 into v_position from public.lesson_contents where lesson_id=v_content.lesson_id;
      insert into public.lesson_contents(id,lesson_id,title,content_type,body,media_url,resource_path,link_url,link_label,settings,position,status,created_at,updated_at)
      values(v_id,v_content.lesson_id,v_content.title,v_content.content_type,v_content.body,v_content.media_url,
        v_content.resource_path,v_content.link_url,v_content.link_label,v_content.settings,v_position,v_content.status,now(),now());
    end if;

  elsif p_action = 'delete_section' then
    select * into v_old_section from public.course_sections where id=v_id and course_id=p_course_id for update;
    if not found then raise exception 'Bab tidak ditemukan di kelas ini.'; end if;
    if to_jsonb(v_old_section) is distinct from p_expected then raise exception 'Bab telah berubah. Muat ulang halaman.'; end if;
    if exists(select 1 from public.course_tasks where section_id=v_id)
      or exists(select 1 from public.course_lesson_progress p join public.lessons l on l.id=p.lesson_id where l.section_id=v_id) then
      raise exception 'Bab terhubung dengan tugas atau progres peserta. Hubungi Admin untuk penghapusan.';
    end if;
    delete from public.course_sections where id=v_id and course_id=p_course_id;

  elsif p_action = 'delete_lesson' then
    select l.* into v_old_lesson from public.lessons l join public.course_sections s on s.id=l.section_id
      where l.id=v_id and s.course_id=p_course_id for update of l;
    if not found then raise exception 'Materi tidak ditemukan di kelas ini.'; end if;
    if to_jsonb(v_old_lesson) is distinct from p_expected then raise exception 'Materi telah berubah. Muat ulang halaman.'; end if;
    if exists(select 1 from public.course_tasks where anchor_lesson_id=v_id)
      or exists(select 1 from public.course_lesson_progress where lesson_id=v_id) then
      raise exception 'Materi terhubung dengan tugas atau progres peserta. Hubungi Admin untuk penghapusan.';
    end if;
    delete from public.lessons where id=v_id and section_id=v_old_lesson.section_id;

  elsif p_action = 'delete_content' then
    select c.* into v_old_content from public.lesson_contents c join public.lessons l on l.id=c.lesson_id
      join public.course_sections s on s.id=l.section_id where c.id=v_id and s.course_id=p_course_id for update of c;
    if not found then raise exception 'Mini Materi tidak ditemukan di kelas ini.'; end if;
    if to_jsonb(v_old_content) is distinct from p_expected then raise exception 'Mini Materi telah berubah. Muat ulang halaman.'; end if;
    delete from public.lesson_contents where id=v_id and lesson_id=v_old_content.lesson_id;

  elsif p_action = 'move_section' then
    v_target := (p_data->>'target_id')::uuid;
    if v_target is null or v_target=v_id then raise exception 'Urutan Bab tidak valid.'; end if;
    select position into v_position from public.course_sections where id=v_id and course_id=p_course_id for update;
    if not found then raise exception 'Bab tidak ditemukan di kelas ini.'; end if;
    select position into v_other_position from public.course_sections where id=v_target and course_id=p_course_id for update;
    if not found then raise exception 'Bab tujuan tidak ditemukan di kelas ini.'; end if;
    if v_position is distinct from (p_data->>'position')::integer or v_other_position is distinct from (p_data->>'target_position')::integer then raise exception 'Urutan telah berubah. Muat ulang halaman.'; end if;
    select coalesce(max(position),-1)+1 into v_temp from public.course_sections where course_id=p_course_id;
    update public.course_sections set position=v_temp where id=v_id and course_id=p_course_id;
    update public.course_sections set position=v_position where id=v_target and course_id=p_course_id;
    update public.course_sections set position=v_other_position where id=v_id and course_id=p_course_id;

  elsif p_action = 'move_lesson' then
    v_target := (p_data->>'target_id')::uuid;
    if v_target is null or v_target=v_id then raise exception 'Urutan materi tidak valid.'; end if;
    select l.* into v_old_lesson from public.lessons l join public.course_sections s on s.id=l.section_id
      where l.id=v_id and s.course_id=p_course_id for update of l;
    if not found then raise exception 'Materi tidak ditemukan di kelas ini.'; end if;
    select position into v_other_position from public.lessons where id=v_target and section_id=v_old_lesson.section_id for update;
    if not found then raise exception 'Materi tujuan bukan milik Bab ini.'; end if;
    v_position := v_old_lesson.position;
    if v_position is distinct from (p_data->>'position')::integer or v_other_position is distinct from (p_data->>'target_position')::integer then raise exception 'Urutan telah berubah. Muat ulang halaman.'; end if;
    select coalesce(max(position),-1)+1 into v_temp from public.lessons where section_id=v_old_lesson.section_id;
    update public.lessons set position=v_temp where id=v_id and section_id=v_old_lesson.section_id;
    update public.lessons set position=v_position,updated_at=now() where id=v_target and section_id=v_old_lesson.section_id;
    update public.lessons set position=v_other_position,updated_at=now() where id=v_id and section_id=v_old_lesson.section_id;

  elsif p_action = 'restore_legacy' then
    select * into v_draft from public.mentor_chapter_drafts d where d.id=v_id
      and d.mentor_user_id=auth.uid() and d.course_id=p_course_id
      and d.status::text in ('draft','pending','revision_requested') and not coalesce(d.is_deleted,false) for update;
    if not found then raise exception 'Draft lama tidak ditemukan atau tidak dapat dipulihkan.'; end if;
    if exists(select 1 from public.mentor_material_legacy_restores where draft_id=v_id) then raise exception 'Draft lama sudah dipulihkan.'; end if;
    if jsonb_typeof(v_draft.payload->'section') is distinct from 'object'
      or jsonb_typeof(v_draft.payload->'lessons') is distinct from 'array' then raise exception 'Format draft lama tidak valid.'; end if;
    select * into v_section from jsonb_populate_record(null::public.course_sections,v_draft.payload->'section');
    if v_section.course_id is distinct from p_course_id then raise exception 'Draft lama bukan milik kelas ini.'; end if;
    v_new_section := gen_random_uuid();
    select coalesce(max(position),-1)+1 into v_position from public.course_sections where course_id=p_course_id;
    insert into public.course_sections(id,course_id,title,description,position,created_at)
    values(v_new_section,p_course_id,left(coalesce(nullif(v_section.title,''),'Bab lama'),145)||' (Draft lama)',v_section.description,v_position,now());
    v_lesson_position := 0;
    for v_lesson_json in select value from jsonb_array_elements(v_draft.payload->'lessons') loop
      select * into v_lesson from jsonb_populate_record(null::public.lessons,v_lesson_json);
      if v_lesson.section_id is distinct from v_draft.section_id then raise exception 'Relasi materi draft lama tidak valid.'; end if;
      if not public.mentor_material_valid_resource(p_course_id,v_lesson.resource_path) then raise exception 'File lama tidak tersedia atau berada di luar kelas ini. Draft asli tetap tersimpan.'; end if;
      if v_lesson.video_url is not null and v_lesson.video_url !~* '^https?://[^[:space:]]+$' then raise exception 'URL materi lama tidak valid. Draft asli tetap tersimpan.'; end if;
      v_new_lesson := gen_random_uuid();
      insert into public.lessons(id,section_id,title,content,video_provider,video_url,resource_path,duration_minutes,is_preview,status,position,created_at,updated_at)
      values(v_new_lesson,v_new_section,v_lesson.title,v_lesson.content,v_lesson.video_provider,v_lesson.video_url,
        v_lesson.resource_path,coalesce(v_lesson.duration_minutes,0),false,'draft',v_lesson_position,now(),now());
      v_lesson_position := v_lesson_position+1;
      v_content_position := 0;
      for v_content_json in select value from jsonb_array_elements(coalesce(v_lesson_json->'contents','[]'::jsonb)) loop
        select * into v_content from jsonb_populate_record(null::public.lesson_contents,v_content_json);
        if v_content.lesson_id is distinct from v_lesson.id then raise exception 'Relasi Mini Materi draft lama tidak valid.'; end if;
        if not public.mentor_material_valid_resource(p_course_id,v_content.resource_path) then raise exception 'File Mini Materi lama tidak tersedia atau berada di luar kelas ini. Draft asli tetap tersimpan.'; end if;
        if (v_content.media_url is not null and v_content.media_url !~* '^https?://[^[:space:]]+$')
           or (v_content.link_url is not null and v_content.link_url !~* '^https?://[^[:space:]]+$') then raise exception 'URL Mini Materi lama tidak valid. Draft asli tetap tersimpan.'; end if;
        insert into public.lesson_contents(id,lesson_id,title,content_type,body,media_url,resource_path,link_url,link_label,settings,position,status,created_at,updated_at)
        values(gen_random_uuid(),v_new_lesson,v_content.title,v_content.content_type,v_content.body,v_content.media_url,
          v_content.resource_path,v_content.link_url,v_content.link_label,v_content.settings,v_content_position,'draft',now(),now());
        v_content_position := v_content_position+1;
      end loop;
    end loop;
    insert into public.mentor_material_legacy_restores(draft_id,course_id,mentor_user_id,restored_section_id)
    values(v_id,p_course_id,auth.uid(),v_new_section);
  else
    raise exception 'Aksi materi tidak dikenali.';
  end if;
end;
$$;
revoke all on function public.mentor_material_write(uuid,text,jsonb,jsonb) from public, anon;
grant execute on function public.mentor_material_write(uuid,text,jsonb,jsonb) to authenticated;

-- File upload/preview hanya untuk folder kelas yang ditugaskan. Tidak memberikan
-- UPDATE/DELETE untuk file Storage lama, sehingga file resmi tidak terhapus oleh
-- perubahan materi Mentor. Kebijakan lain (Admin/member) tetap tidak diubah.
create or replace function public.mentor_material_storage_course(p_name text)
returns uuid
language sql immutable
set search_path = ''
as $$
  select case when split_part(p_name,'/',1)='courses'
    and split_part(p_name,'/',2) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and split_part(p_name,'/',3)='lessons'
    and split_part(p_name,'/',4) <> ''
    and split_part(p_name,'/',5) <> ''
    and p_name !~ '(^|/)\.\.(/|$)'
    then split_part(p_name,'/',2)::uuid else null end;
$$;
revoke all on function public.mentor_material_storage_course(text) from public, anon;
grant execute on function public.mentor_material_storage_course(text) to authenticated;

drop policy if exists "mentor_direct_material_select" on storage.objects;
create policy "mentor_direct_material_select" on storage.objects for select to authenticated
using (bucket_id='learning-resources' and public.mentor_can_manage_material(public.mentor_material_storage_course(name)));

drop policy if exists "mentor_direct_material_insert" on storage.objects;
create policy "mentor_direct_material_insert" on storage.objects for insert to authenticated
with check (bucket_id='learning-resources' and public.mentor_can_manage_material(public.mentor_material_storage_course(name)));

-- Tutup RPC mutasi alur persetujuan lama agar client versi lama tidak bisa membuat
-- pengajuan baru atau menyetujui snapshot lama. Riwayat tetap ada.
do $$
declare v_proc record;
begin
  for v_proc in select p.oid::regprocedure as signature from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname in
      ('save_mentor_chapter_draft','submit_mentor_chapter_draft','discard_mentor_chapter_draft',
       'review_mentor_chapter_submission','allow_mentor_chapter_revision')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated',v_proc.signature);
  end loop;
end;
$$;

-- Badge pengajuan lama tidak lagi relevan; hanya notifikasi menuju dua rute lama.
-- Tidak menyentuh notifikasi tugas, profil Mentor, keuangan atau kelulusan.
do $$
begin
  if to_regclass('public.app_notifications') is not null then
    update public.app_notifications
      set is_read=true, resolved_at=coalesce(resolved_at,now())
      where href in ('/admin/mentor/publikasi','/mentor/publikasi');
  end if;
end;
$$;

notify pgrst, 'reload schema';
commit;
