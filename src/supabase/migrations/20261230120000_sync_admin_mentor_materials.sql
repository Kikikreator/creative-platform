-- Kiki Creator Class: Admin + Mentor memakai satu transaksi kurikulum.
-- Jalankan SETELAH 20261230110000_mentor_direct_materials.sql, sebelum memasang TSX.
begin;

do $$
begin
  if to_regprocedure('public.mentor_material_write(uuid,text,jsonb,jsonb)') is null
     or to_regprocedure('public.mentor_material_valid_resource(uuid,text)') is null then
    raise exception 'Jalankan migrasi mentor_direct_materials terlebih dahulu.';
  end if;
  -- Validasi kolom yang dipakai untuk proteksi kelulusan.
  perform e.course_id, e.user_id, e.status from public.enrollments e limit 0;
  perform t.course_id,t.section_id,t.anchor_lesson_id,t.status from public.course_tasks t limit 0;
  perform h.payload,h.base_snapshot from public.mentor_chapter_submissions h limit 0;
  perform o.created_at from storage.objects o limit 0;
  perform p.course_id, p.user_id, p.lesson_id from public.course_lesson_progress p limit 0;
  perform c.course_id, c.user_id, c.revoked_at from public.course_certificates c limit 0;
  perform s.course_id, s.enabled from public.course_certificate_settings s limit 0;
end $$;

create or replace function public.material_staff_can_manage(p_course_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and p_course_id is not null
    and exists(select 1 from public.courses c where c.id=p_course_id)
    and (exists(select 1 from public.user_roles r where r.user_id=auth.uid() and r.role::text='admin')
      or public.mentor_can_manage_material(p_course_id));
$$;
revoke all on function public.material_staff_can_manage(uuid) from public, anon;
grant execute on function public.material_staff_can_manage(uuid) to authenticated;

-- Hash seluruh snapshot kurikulum, bukan hanya baris yang diedit. Termasuk anak Bab.
-- Pembacaan & pemeriksaan hash berasal dari snapshot database; nilai null tidak diterima.
create or replace function public.material_workspace_snapshot(p_course_id uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
 'sections',coalesce((select jsonb_agg(to_jsonb(s) order by s.position,s.id) from public.course_sections s where s.course_id=p_course_id),'[]'::jsonb),
 'lessons',coalesce((select jsonb_agg(to_jsonb(l) order by l.position,l.id) from public.lessons l join public.course_sections s on s.id=l.section_id where s.course_id=p_course_id),'[]'::jsonb),
 'contents',coalesce((select jsonb_agg(to_jsonb(c) order by c.position,c.id) from public.lesson_contents c join public.lessons l on l.id=c.lesson_id join public.course_sections s on s.id=l.section_id where s.course_id=p_course_id),'[]'::jsonb));
$$;
revoke all on function public.material_workspace_snapshot(uuid) from public, anon, authenticated;

create or replace function public.material_workspace_read(p_course_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_snapshot jsonb;
begin
  if not public.material_staff_can_manage(p_course_id) then
    raise exception 'Akses ditolak: kelas tidak ditugaskan kepada Mentor.' using errcode='42501';
  end if;
  v_snapshot := public.material_workspace_snapshot(p_course_id);
  return v_snapshot || jsonb_build_object(
    'revision',md5(v_snapshot::text),
    'active_enrollments',(select count(*) from public.enrollments e where e.course_id=p_course_id and e.status::text='active'),
    'legacy_drafts',case when public.mentor_can_manage_material(p_course_id)
      then coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'title',coalesce(d.title,'Bab lama'),'updated_at',d.updated_at) order by d.updated_at desc)
       from public.mentor_chapter_drafts d where d.course_id=p_course_id and d.mentor_user_id=auth.uid()
        and d.status::text in ('draft','pending','revision_requested') and not coalesce(d.is_deleted,false)
        and not exists(select 1 from public.mentor_material_legacy_restores r where r.draft_id=d.id)), '[]'::jsonb)
      else '[]'::jsonb end);
end $$;
revoke all on function public.material_workspace_read(uuid) from public, anon;
grant execute on function public.material_workspace_read(uuid) to authenticated;

-- Perlindungan penghapusan/unpublish publikasi yang memiliki tugas/progres.
create or replace function public.material_lesson_has_dependencies(p_lesson uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.course_tasks t where t.anchor_lesson_id=p_lesson)
    or exists(select 1 from public.course_lesson_progress p where p.lesson_id=p_lesson);
$$;
revoke all on function public.material_lesson_has_dependencies(uuid) from public,anon,authenticated;

-- Jangan mengubah persyaratan materi untuk peserta aktif yang sudah
-- menyelesaikan seluruh materi saat sertifikat aktif tetapi belum menerima sertifikat.
-- Tidak mengubah RPC kelulusan yang skema aslinya tidak tersedia.
create or replace function public.material_check_new_publication(p_course uuid,p_confirm boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
  if exists(select 1 from public.lessons l join public.course_sections s on s.id=l.section_id
       where s.course_id=p_course and l.status::text='published')
     and exists(select 1 from public.course_certificate_settings cs where cs.course_id=p_course and cs.enabled)
     and exists(
       select 1 from public.enrollments e
       where e.course_id=p_course and e.status::text='active'
       and not exists(select 1 from public.course_certificates c where c.course_id=p_course and c.user_id=e.user_id and c.revoked_at is null)
       and not exists(
         select 1 from public.lessons l join public.course_sections s on s.id=l.section_id
         where s.course_id=p_course and l.status::text='published'
         and not exists(select 1 from public.course_lesson_progress p
          where p.course_id=p_course and p.user_id=e.user_id and p.lesson_id=l.id))
     ) then
    raise exception 'Ada peserta aktif yang sudah menyelesaikan materi dan belum mendapat sertifikat. Simpan sebagai Draft, tambahkan Mini Materi pada materi yang ada, atau selesaikan proses sertifikat sebelum menerbitkan materi inti baru.';
  end if;
  if not coalesce(p_confirm,false) and exists(select 1 from public.enrollments e where e.course_id=p_course and e.status::text='active') then
    raise exception 'Publikasi menambah materi wajib untuk peserta aktif. Muat ulang dan konfirmasi penerbitan.';
  end if;
end $$;
revoke all on function public.material_check_new_publication(uuid,boolean) from public,anon,authenticated;

-- Tombstone file: klaim atomik, tidak boleh dipakai kembali bahkan jika penghapusan
-- Storage tertunda. Riwayat draft dan referensi resmi diperiksa sebelum klaim.
create table if not exists public.material_gc_claims (
  path text primary key,
  course_id uuid not null,
  claimed_at timestamptz not null default now()
);
alter table public.material_gc_claims enable row level security;
revoke all on table public.material_gc_claims from public,anon,authenticated;

create or replace function public.material_gc_path_in_use(p_path text)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.lessons l where strpos(regexp_replace(to_jsonb(l)::text,'%2f','/','gi'),p_path)>0)
    or exists(select 1 from public.lesson_contents c where strpos(regexp_replace(to_jsonb(c)::text,'%2f','/','gi'),p_path)>0)
    or exists(select 1 from public.mentor_chapter_drafts d where strpos(regexp_replace(to_jsonb(d)::text,'%2f','/','gi'),p_path)>0)
    or exists(select 1 from public.mentor_chapter_submissions h where strpos(regexp_replace(to_jsonb(h)::text,'%2f','/','gi'),p_path)>0)
    or exists(select 1 from public.course_tasks t where strpos(regexp_replace(to_jsonb(t)::text,'%2f','/','gi'),p_path)>0)
    or exists(select 1 from public.courses c where strpos(regexp_replace(to_jsonb(c)::text,'%2f','/','gi'),p_path)>0);
$$;
revoke all on function public.material_gc_path_in_use(text) from public,anon,authenticated;

create or replace function public.material_gc_claim(p_course_id uuid)
returns text[] language plpgsql security definer set search_path='' as $$
declare v_name text; v_paths text[] := array[]::text[];
begin
  if not public.material_staff_can_manage(p_course_id) then raise exception 'Akses ditolak.' using errcode='42501'; end if;
  -- Satu lock global untuk klaim vs perubahan referensi (termasuk URL lintas kelas).
  perform pg_advisory_xact_lock(hashtextextended('kcc-material-storage',0));
  for v_name in
    select o.name from storage.objects o where o.bucket_id='learning-resources'
      and o.name like 'courses/'||p_course_id::text||'/lessons/%'
      and public.mentor_material_storage_course(o.name)=p_course_id
      and o.name ~* '^courses/[0-9a-f-]{36}/lessons/[0-9a-f-]{36}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-[a-z0-9._-]+$'
      and o.created_at < now()-interval '48 hours'
      and not public.material_gc_path_in_use(o.name)
    order by o.created_at limit 10
  loop
    insert into public.material_gc_claims(path,course_id) values(v_name,p_course_id) on conflict(path) do nothing;
    v_paths := array_append(v_paths,v_name);
  end loop;
  return v_paths;
end $$;
revoke all on function public.material_gc_claim(uuid) from public,anon;
grant execute on function public.material_gc_claim(uuid) to authenticated;

-- Dipanggil oleh RLS Storage. Tombstone juga dicek ulang terhadap semua referensi.
create or replace function public.material_gc_can_delete(p_path text)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.material_gc_claims g where g.path=p_path
     and public.material_staff_can_manage(g.course_id))
     and not public.material_gc_path_in_use(p_path);
$$;
revoke all on function public.material_gc_can_delete(text) from public,anon;
grant execute on function public.material_gc_can_delete(text) to authenticated;

-- Tahan semua perubahan referensi terhadap klaim GC, termasuk pemulihan draft.
-- Tabel tugas/kelas/draft ikut dicek karena teks/URL bisa mereferensikan file lama.
create or replace function public.material_gc_guard_reference()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('kcc-material-storage',0));
  if exists(select 1 from public.material_gc_claims g where strpos(regexp_replace(to_jsonb(new)::text,'%2f','/','gi'),g.path)>0) then
    raise exception 'File materi sudah masuk proses pembersihan. Unggah file baru.';
  end if;
  return new;
end $$;
revoke all on function public.material_gc_guard_reference() from public,anon,authenticated;

-- Amankan operasi publikasi dari penyimpanan progres/tugas bersamaan.
-- Semua lintasan penulisan resmi menggunakan lock kelas yang sama.
create or replace function public.material_lock_related_course()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_course uuid; v_old_course uuid; v_changed boolean;
begin
  if tg_op <> 'INSERT' then v_old_course := old.course_id; end if;
  if tg_op <> 'DELETE' then v_course := new.course_id; end if;
  -- Lock kedua kelas dengan urutan deterministik bila ada pindah kelas.
  if v_old_course is not null and v_course is not null and v_old_course<>v_course then
    perform pg_advisory_xact_lock(hashtextextended('kcc-material:'||least(v_old_course,v_course)::text,0));
    perform pg_advisory_xact_lock(hashtextextended('kcc-material:'||greatest(v_old_course,v_course)::text,0));
  elsif coalesce(v_course,v_old_course) is not null then
    perform pg_advisory_xact_lock(hashtextextended('kcc-material:'||coalesce(v_course,v_old_course)::text,0));
  end if;
  if tg_op='DELETE' then return old; end if;
  if tg_table_name='course_tasks' then
    v_changed := tg_op='INSERT';
    if tg_op='UPDATE' then
      v_changed := new.course_id is distinct from old.course_id or new.section_id is distinct from old.section_id
        or new.anchor_lesson_id is distinct from old.anchor_lesson_id or new.status is distinct from old.status;
    end if;
    if v_changed then
      if new.section_id is not null and not exists(select 1 from public.course_sections s
        where s.id=new.section_id and s.course_id=new.course_id) then
        raise exception 'Bab tugas tidak ditemukan. Muat ulang daftar Bab.';
      end if;
      if new.anchor_lesson_id is not null and not exists(select 1 from public.lessons l join public.course_sections s on s.id=l.section_id
        where l.id=new.anchor_lesson_id and s.id=new.section_id and s.course_id=new.course_id
        and (new.status::text<>'published' or l.status::text='published')) then
        raise exception 'Materi acuan tidak tersedia atau belum dipublikasikan. Pilih materi terbit, atau simpan tugas sebagai Draft.';
      end if;
    end if;
  elsif tg_table_name='course_lesson_progress' then
    v_changed := tg_op='INSERT';
    if tg_op='UPDATE' then
      v_changed := new.course_id is distinct from old.course_id or new.lesson_id is distinct from old.lesson_id;
    end if;
    if v_changed then
      if not exists(select 1 from public.lessons l join public.course_sections s on s.id=l.section_id
        where l.id=new.lesson_id and s.course_id=new.course_id and l.status::text='published') then
        raise exception 'Materi tidak lagi tersedia. Muat ulang halaman belajar.';
      end if;
    end if;
  end if;
  return new;
end $$;
revoke all on function public.material_lock_related_course() from public,anon,authenticated;

create or replace function public.material_workspace_write(
  p_course_id uuid,
  p_action text,
  p_data jsonb,
  p_expected jsonb,
  p_revision text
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
  v_order uuid[];
  v_current uuid[];
  v_index integer;
begin
  if not public.material_staff_can_manage(p_course_id) then
    raise exception 'Akses ditolak: Mentor tidak ditugaskan pada kelas tersebut.' using errcode = '42501';
  end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' or p_data->>'id' is null then
    raise exception 'Data materi tidak valid.';
  end if;
  v_id := (p_data->>'id')::uuid;

  -- Global Storage lock lebih dulu, lalu lock kelas. Admin dan Mentor sama.
  perform pg_advisory_xact_lock(hashtextextended('kcc-material-storage',0));
  perform pg_advisory_xact_lock(hashtextextended('kcc-material:'||p_course_id::text,0));
  perform 1 from public.courses where id=p_course_id for key share;
  if not found then raise exception 'Kelas tidak ditemukan.'; end if;
  -- Tahan role yang memberi akses dan penugasan Mentor hingga commit.
  perform 1 from public.user_roles r where r.user_id=auth.uid() and r.role::text='admin' for share;
  if not found then
    perform 1 from public.user_roles r where r.user_id=auth.uid() and r.role::text='instructor' for share;
    if not found then raise exception 'Akses ditolak.' using errcode='42501'; end if;
    perform 1 from public.course_task_mentors m where m.mentor_user_id=auth.uid() and m.course_id=p_course_id for share;
    if not found then raise exception 'Penugasan kelas telah berubah.' using errcode='42501'; end if;
  end if;
  if not public.material_staff_can_manage(p_course_id) then raise exception 'Akses kelas telah berubah.' using errcode='42501'; end if;
  if p_revision is null or p_revision is distinct from md5(public.material_workspace_snapshot(p_course_id)::text) then
    raise exception 'Kurikulum sudah diperbarui oleh Admin atau Mentor lain. Tutup editor, muat ulang, lalu buka kembali.' using errcode='40001';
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
      if v_old_lesson.status::text='published' and v_lesson.status::text='draft'
         and public.material_lesson_has_dependencies(v_id) then
        raise exception 'Materi terhubung dengan tugas atau progres peserta. Materi tetap dapat diedit, tetapi tidak dapat dijadikan Draft sebelum relasinya diselesaikan.';
      end if;
      if v_old_lesson.status::text is distinct from 'published' and v_lesson.status::text='published' then
        perform public.material_check_new_publication(p_course_id,(p_data->>'confirm_curriculum_change')::boolean);
      end if;
      update public.lessons set title = v_lesson.title, content = v_lesson.content, video_provider = v_lesson.video_provider,
        video_url = v_lesson.video_url, resource_path = v_lesson.resource_path, duration_minutes = v_lesson.duration_minutes,
        is_preview = v_lesson.is_preview, status = v_lesson.status, updated_at = now()
      where id = v_id and section_id = v_lesson.section_id;
    else
      if p_expected is not null then raise exception 'Materi sudah dihapus. Muat ulang halaman.'; end if;
      if not public.mentor_material_valid_resource(p_course_id,v_lesson.resource_path) then raise exception 'File materi tidak berada di kelas ini.'; end if;
      if v_lesson.video_url is not null and v_lesson.video_url !~* '^https?://[^[:space:]]+$' then raise exception 'Gunakan URL HTTP/HTTPS yang valid.'; end if;
      if v_lesson.status::text='published' then
        perform public.material_check_new_publication(p_course_id,(p_data->>'confirm_curriculum_change')::boolean);
      end if;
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
    if exists(select 1 from public.course_tasks where section_id=v_id
       or anchor_lesson_id in (select id from public.lessons where section_id=v_id))
      or exists(select 1 from public.course_lesson_progress p join public.lessons l on l.id=p.lesson_id where l.section_id=v_id) then
      raise exception 'Bab terhubung dengan tugas atau progres peserta. Lepaskan relasi tugas melalui Manajemen Tugas; progres peserta tidak boleh dihapus dari editor materi.';
    end if;
    -- Hapus anak secara eksplisit dalam transaksi, tanpa bergantung pada CASCADE.
    delete from public.lesson_contents where lesson_id in (select id from public.lessons where section_id=v_id);
    delete from public.lessons where section_id=v_id;
    delete from public.course_sections where id=v_id and course_id=p_course_id;

  elsif p_action = 'delete_lesson' then
    select l.* into v_old_lesson from public.lessons l join public.course_sections s on s.id=l.section_id
      where l.id=v_id and s.course_id=p_course_id for update of l;
    if not found then raise exception 'Materi tidak ditemukan di kelas ini.'; end if;
    if to_jsonb(v_old_lesson) is distinct from p_expected then raise exception 'Materi telah berubah. Muat ulang halaman.'; end if;
    if exists(select 1 from public.course_tasks where anchor_lesson_id=v_id)
      or exists(select 1 from public.course_lesson_progress where lesson_id=v_id) then
      raise exception 'Materi terhubung dengan tugas atau progres peserta. Lepaskan relasi tugas melalui Manajemen Tugas; progres peserta tidak boleh dihapus dari editor materi.';
    end if;
    delete from public.lesson_contents where lesson_id=v_id;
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

  elsif p_action in ('reorder_sections','reorder_lessons','reorder_contents') then
    if jsonb_typeof(p_data->'ordered_ids') is distinct from 'array' then raise exception 'Urutan tidak valid.'; end if;
    select coalesce(array_agg(x.value::uuid order by x.ordinality),array[]::uuid[]) into v_order
      from jsonb_array_elements_text(p_data->'ordered_ids') with ordinality x(value,ordinality);
    if p_action='reorder_sections' then
      if v_id<>p_course_id then raise exception 'Kelas tidak valid.'; end if;
      select coalesce(array_agg(id order by id),array[]::uuid[]),coalesce(max(position),-1)
        into v_current,v_temp from public.course_sections where course_id=p_course_id;
    elsif p_action='reorder_lessons' then
      if not exists(select 1 from public.course_sections where id=v_id and course_id=p_course_id) then raise exception 'Bab tidak valid.'; end if;
      select coalesce(array_agg(id order by id),array[]::uuid[]),coalesce(max(position),-1)
        into v_current,v_temp from public.lessons where section_id=v_id;
    else
      if not exists(select 1 from public.lessons l join public.course_sections s on s.id=l.section_id where l.id=v_id and s.course_id=p_course_id) then raise exception 'Materi tidak valid.'; end if;
      select coalesce(array_agg(id order by id),array[]::uuid[]),coalesce(max(position),-1)
        into v_current,v_temp from public.lesson_contents where lesson_id=v_id;
    end if;
    if v_current is distinct from (select coalesce(array_agg(x order by x),array[]::uuid[]) from unnest(v_order) x) then
      raise exception 'Daftar urutan telah berubah atau tidak valid. Muat ulang.';
    end if;
    -- Pindahkan semua posisi ke rentang kosong untuk unique constraint, satu transaksi.
    for v_index in 1..cardinality(v_order) loop
      if p_action='reorder_sections' then update public.course_sections set position=v_temp+v_index where id=v_order[v_index] and course_id=p_course_id;
      elsif p_action='reorder_lessons' then update public.lessons set position=v_temp+v_index where id=v_order[v_index] and section_id=v_id;
      else update public.lesson_contents set position=v_temp+v_index where id=v_order[v_index] and lesson_id=v_id;
      end if;
    end loop;
    for v_index in 1..cardinality(v_order) loop
      if p_action='reorder_sections' then update public.course_sections set position=v_index-1 where id=v_order[v_index] and course_id=p_course_id;
      elsif p_action='reorder_lessons' then update public.lessons set position=v_index-1,updated_at=now() where id=v_order[v_index] and section_id=v_id;
      else update public.lesson_contents set position=v_index-1,updated_at=now() where id=v_order[v_index] and lesson_id=v_id;
      end if;
    end loop;

  elsif p_action = 'restore_legacy' then
    if not public.mentor_can_manage_material(p_course_id) then raise exception 'Hanya Mentor pemilik draft yang dapat memulihkan draft lama.'; end if;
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


revoke all on function public.material_workspace_write(uuid,text,jsonb,jsonb,text) from public,anon;
grant execute on function public.material_workspace_write(uuid,text,jsonb,jsonb,text) to authenticated;
-- Client lama tidak boleh melewati pemeriksaan snapshot baru.
revoke execute on function public.mentor_material_write(uuid,text,jsonb,jsonb) from public,anon,authenticated;

-- Akses SELECT untuk staff yang sah pada kurikulum (termasuk draft untuk form tugas).
create or replace function public.material_staff_section(p_section uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.course_sections s where s.id=p_section and public.material_staff_can_manage(s.course_id));
$$;
create or replace function public.material_staff_lesson(p_lesson uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.lessons l join public.course_sections s on s.id=l.section_id
    where l.id=p_lesson and public.material_staff_can_manage(s.course_id));
$$;
revoke all on function public.material_staff_section(uuid),public.material_staff_lesson(uuid) from public,anon;
grant execute on function public.material_staff_section(uuid),public.material_staff_lesson(uuid) to authenticated;
drop policy if exists material_staff_read on public.course_sections;
create policy material_staff_read on public.course_sections for select to authenticated using(public.material_staff_can_manage(course_id));
drop policy if exists material_staff_read on public.lessons;
create policy material_staff_read on public.lessons for select to authenticated using(public.material_staff_section(section_id));
drop policy if exists material_staff_read on public.lesson_contents;
create policy material_staff_read on public.lesson_contents for select to authenticated using(public.material_staff_lesson(lesson_id));

-- Hanya jalur RPC untuk perubahan dari aplikasi. SELECT dan hak akses service-role
-- tetap seperti sebelumnya. FK cascade dari penghapusan kelas oleh Admin tetap berlaku.
do $$
declare t text;
begin
  foreach t in array array['course_sections','lessons','lesson_contents'] loop
    if not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
       where n.nspname='public' and c.relname=t and c.relrowsecurity) then
       raise exception 'RLS pada % belum aktif; hentikan migrasi dan audit policy terlebih dahulu.',t;
    end if;
    execute format('drop policy if exists material_rpc_insert on public.%I',t);
    execute format('create policy material_rpc_insert on public.%I as restrictive for insert to authenticated,anon with check(false)',t);
    execute format('drop policy if exists material_rpc_update on public.%I',t);
    execute format('create policy material_rpc_update on public.%I as restrictive for update to authenticated,anon using(false) with check(false)',t);
    execute format('drop policy if exists material_rpc_delete on public.%I',t);
    execute format('create policy material_rpc_delete on public.%I as restrictive for delete to authenticated,anon using(false)',t);
  end loop;
  foreach t in array array['lessons','lesson_contents','mentor_chapter_drafts','mentor_chapter_submissions','course_tasks','courses'] loop
    execute format('drop trigger if exists material_gc_guard on public.%I',t);
    execute format('create trigger material_gc_guard before insert or update on public.%I for each row execute function public.material_gc_guard_reference()',t);
  end loop;
  foreach t in array array['course_tasks','course_lesson_progress'] loop
    execute format('drop trigger if exists material_related_lock on public.%I',t);
    execute format('create trigger material_related_lock before insert or update or delete on public.%I for each row execute function public.material_lock_related_course()',t);
  end loop;
end $$;

-- Sertifikat terbit tetap dapat dibaca pemiliknya walaupun kurikulum berkembang.
-- Tidak memperluas pembacaan kepada pengguna lain dan tidak mengubah revocation.
drop policy if exists material_issued_certificate_archive on public.course_certificates;
create policy material_issued_certificate_archive on public.course_certificates for select to authenticated
using(user_id=auth.uid() and revoked_at is null);

-- Opsi posisi tugas berasal dari satu snapshot kurikulum resmi, termasuk Draft.
create or replace function public.material_task_options(p_course_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not public.material_staff_can_manage(p_course_id) then raise exception 'Akses ditolak.' using errcode='42501'; end if;
  return jsonb_build_object(
    'sections',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'course_id',s.course_id,'title',s.title,'position',s.position) order by s.position,s.id) from public.course_sections s where s.course_id=p_course_id),'[]'::jsonb),
    'lessons',coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'section_id',l.section_id,'title',l.title,'position',l.position,'status',l.status) order by l.position,l.id) from public.lessons l join public.course_sections s on s.id=l.section_id where s.course_id=p_course_id),'[]'::jsonb));
end $$;
revoke all on function public.material_task_options(uuid) from public,anon;
grant execute on function public.material_task_options(uuid) to authenticated;

-- File hasil pemulihan draft mungkin berada di folder ID materi asal. Otorisasi
-- peserta berdasarkan referensi material yang benar-benar terbit + enrollment.
create or replace function public.material_member_file_access(p_path text)
returns boolean language sql stable security definer set search_path='' as $$
  select auth.uid() is not null
    and exists(select 1 from public.user_roles r where r.user_id=auth.uid() and r.role::text='member')
    and not exists(select 1 from public.user_roles r where r.user_id=auth.uid() and r.role::text in ('admin','instructor'))
    and exists(
    select 1 from public.lessons l join public.course_sections s on s.id=l.section_id
    join public.courses c on c.id=s.course_id
    join public.enrollments e on e.course_id=s.course_id
    where c.status::text='published' and l.status::text='published'
      and e.user_id=auth.uid() and e.status::text='active'
      and (l.resource_path=p_path or exists(select 1 from public.lesson_contents m
        where m.lesson_id=l.id and m.status::text='published' and m.resource_path=p_path)));
$$;
revoke all on function public.material_member_file_access(text) from public,anon;
grant execute on function public.material_member_file_access(text) to authenticated;
drop policy if exists material_member_storage_read on storage.objects;
create policy material_member_storage_read on storage.objects for select to authenticated
using(bucket_id='learning-resources' and public.material_member_file_access(name));

create or replace function public.material_gc_not_claimed(p_path text)
returns boolean language sql stable security definer set search_path='' as $$
  select not exists(select 1 from public.material_gc_claims g where g.path=p_path);
$$;
revoke all on function public.material_gc_not_claimed(text) from public,anon;
grant execute on function public.material_gc_not_claimed(text) to authenticated;
drop policy if exists material_gc_insert_guard on storage.objects;
create policy material_gc_insert_guard on storage.objects as restrictive for insert to authenticated
with check(bucket_id<>'learning-resources' or public.material_gc_not_claimed(name));
-- Gunakan Storage API (bukan menghapus storage.objects via SQL).
-- Pertahankan kebijakan bucket lain dan file non-kurikulum.
drop policy if exists material_gc_delete_allowed on storage.objects;
create policy material_gc_delete_allowed on storage.objects for delete to authenticated
using(bucket_id='learning-resources' and public.material_gc_can_delete(name));
drop policy if exists material_gc_delete_guard on storage.objects;
create policy material_gc_delete_guard on storage.objects as restrictive for delete to authenticated
using(bucket_id<>'learning-resources' or public.material_gc_can_delete(name));
-- Admin dan Mentor memiliki akses upload/preview pada kelas sah; policy lama lain tetap.
drop policy if exists material_staff_storage_read on storage.objects;
create policy material_staff_storage_read on storage.objects for select to authenticated
using(bucket_id='learning-resources' and public.material_staff_can_manage(public.mentor_material_storage_course(name)));
drop policy if exists material_staff_storage_insert on storage.objects;
create policy material_staff_storage_insert on storage.objects for insert to authenticated
with check(bucket_id='learning-resources' and public.material_staff_can_manage(public.mentor_material_storage_course(name)));
-- File pembelajaran bersifat immutable. Editor selalu upload path baru (upsert false).
drop policy if exists material_storage_immutable on storage.objects;
create policy material_storage_immutable on storage.objects as restrictive for update to authenticated
using(bucket_id<>'learning-resources') with check(bucket_id<>'learning-resources');

drop policy if exists material_anon_no_insert on storage.objects;
create policy material_anon_no_insert on storage.objects as restrictive for insert to anon
with check(bucket_id<>'learning-resources');
drop policy if exists material_anon_no_delete on storage.objects;
create policy material_anon_no_delete on storage.objects as restrictive for delete to anon
using(bucket_id<>'learning-resources');
drop policy if exists material_anon_no_update on storage.objects;
create policy material_anon_no_update on storage.objects as restrictive for update to anon
using(bucket_id<>'learning-resources') with check(bucket_id<>'learning-resources');

notify pgrst,'reload schema';
commit;
