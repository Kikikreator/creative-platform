"use server";

import { revalidatePath } from "next/cache";
import { getDesignAdminContext } from "@/lib/jasa-desain/auth-server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

async function adminClient() {
  const context = await getDesignAdminContext();
  return context?.supabase ?? null;
}

export async function saveDesignServiceSettings(formData: FormData) {
  const supabase = await adminClient();
  if (!supabase) return { success: false, message: "Akses admin tidak ditemukan." };

  const dp = Number(formData.get("dpPercentage"));
  const allowFullPayment = formData.get("allowFullPayment") === "on";
  const days = Number(formData.get("publicCalendarDays"));
  const platformShare = Number(formData.get("platformSharePercentage"));
  const designerShare = Number(formData.get("designerSharePercentage"));
  const workWeekdays = formData.getAll("workWeekdays").map((value) => Number(value));
  const acceptingOrders = formData.get("acceptingOrders") === "on";

  if (!Number.isFinite(dp) || dp <= 0 || dp >= 100) return { success: false, message: "Persentase DP harus lebih dari 0 dan kurang dari 100." };
  if (!Number.isInteger(days) || days < 14 || days > 180) return { success: false, message: "Rentang kalender harus 14–180 hari." };
  if (!Number.isFinite(platformShare) || !Number.isFinite(designerShare) || platformShare < 0 || designerShare < 0 || platformShare > 100 || designerShare > 100 || Math.round((platformShare + designerShare) * 100) !== 10000) {
    return { success: false, message: "Persentase pengelola dan desainer harus berjumlah tepat 100%." };
  }
  if (!workWeekdays.length || workWeekdays.some((day) => !Number.isInteger(day) || day < 1 || day > 7)) {
    return { success: false, message: "Pilih minimal satu hari kerja yang valid." };
  }

  const { error } = await supabase.from("design_service_settings").upsert({
    id: true,
    dp_percentage: dp,
    allow_full_payment: allowFullPayment,
    public_calendar_days: days,
    platform_share_percentage: platformShare,
    designer_share_percentage: designerShare,
    work_weekdays: [...new Set(workWeekdays)].sort((a, b) => a - b),
    accepting_orders: acceptingOrders,
    updated_at: new Date().toISOString(),
  });
  if (error) return { success: false, message: error.message };

  revalidatePath("/jasa-desain/admin/pengaturan");
  revalidatePath("/jasa-desain/admin/pesanan");
  revalidatePath("/jasa-desain/kalender");
  revalidatePath("/jasa-desain/pesan");
  return { success: true, message: "Pengaturan jasa desain berhasil disimpan." };
}

export async function saveCalendarCapacity(formData: FormData) {
  const supabase = await adminClient();
  if (!supabase) return { success: false, message: "Akses admin tidak ditemukan." };
  const date = String(formData.get("workDate") ?? "");
  const slots = Number(formData.get("totalSlots"));
  const note = String(formData.get("noteInternal") ?? "").trim().slice(0, 300);
  const parsedDate = new Date(`${date}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) return { success: false, message: "Tanggal tidak valid." };
  const todayJakarta = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
  if (date < todayJakarta) return { success: false, message: "Tanggal kapasitas tidak boleh berada di masa lalu." };
  if (!Number.isInteger(slots) || slots < 0 || slots > 500) return { success: false, message: "Kapasitas harus 0–500 slot." };
  const { error } = await supabase.from("design_calendar_capacity").upsert({ work_date: date, total_slots: slots, note_internal: note, updated_at: new Date().toISOString() });
  if (error) return { success: false, message: error.message };
  revalidatePath("/jasa-desain/kalender");
  revalidatePath("/jasa-desain/admin/kalender");
  return { success: true, message: slots === 0 ? "Tanggal ditandai penuh / tidak menerima pesanan." : `Kapasitas ${slots} slot berhasil disimpan.` };
}

type DesignAccountResult = { success: boolean; message: string };

type DesignAccountInput = {
  email: string;
  username: string;
  password: string;
  name: string;
  specialties: string[];
  publicBio: string;
  capacity: number;
  isPublic: boolean;
  active: boolean;
};

async function findAuthUserByEmail(service: ReturnType<typeof createServiceRoleClient>, email: string) {
  for (let page = 1; page <= 20; page += 1) {
    const { data, error } = await service.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(`Tidak dapat memeriksa akun Supabase: ${error.message}`);
    const match = data.users.find((user) => user.email?.toLowerCase() === email);
    if (match) return match;
    if (data.users.length < 1000) break;
  }
  return null;
}

/**
 * Admin creates the designer account directly. No invitation or email delivery is used.
 * The recovery email is also the Supabase Auth email; login accepts username or email.
 */
export async function createDesignTeamMemberAccount(formData: FormData): Promise<DesignAccountResult> {
  const context = await getDesignAdminContext();
  if (!context) return { success: false, message: "Akses admin Jasa Desain tidak ditemukan." };

  const email = String(formData.get("email") ?? "").trim().toLowerCase().slice(0, 160);
  const username = String(formData.get("username") ?? "").trim().toLowerCase().slice(0, 32);
  const password = String(formData.get("password") ?? "");
  const name = String(formData.get("displayName") ?? "").trim().slice(0, 100);
  const specialties = String(formData.get("specialties") ?? "").split(",").map((value) => value.trim()).filter(Boolean).slice(0, 12);
  const publicBio = String(formData.get("publicBio") ?? "").trim().slice(0, 240);
  const capacity = Number(formData.get("maxConcurrentProjects"));
  const isPublic = formData.get("isPublic") === "on";
  const active = formData.get("isActive") === "on";

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { success: false, message: "Masukkan email pemulihan yang valid." };
  if (!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(username)) return { success: false, message: "Username harus 3–32 karakter, diawali huruf/angka, dan hanya berisi huruf kecil, angka, titik, garis bawah, atau tanda hubung." };
  if (password.length < 8 || password.length > 72) return { success: false, message: "Password harus terdiri dari 8–72 karakter." };
  if (name.length < 2) return { success: false, message: "Nama desainer minimal 2 karakter." };
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 50) return { success: false, message: "Kapasitas proyek harus 1–50." };

  let service: ReturnType<typeof createServiceRoleClient>;
  try {
    service = createServiceRoleClient();
  } catch (error) {
    return { success: false, message: error instanceof Error ? error.message : "Kunci server Supabase belum dikonfigurasi." };
  }

  let createdAuthUserId: string | null = null;
  try {
    let authUser = await findAuthUserByEmail(service, email);

    const { data: usernameConflict, error: usernameError } = await service
      .from("jasa_design_staff")
      .select("user_id")
      .eq("username", username)
      .maybeSingle();
    if (usernameError) throw new Error(`Gagal memeriksa username: ${usernameError.message}`);
    if (usernameConflict && usernameConflict.user_id !== authUser?.id) {
      throw new Error("Username sudah digunakan. Silakan pilih username lain.");
    }

    const { data: emailConflict, error: emailError } = await service
      .from("design_team_members")
      .select("id,auth_user_id,invitation_status")
      .eq("email", email)
      .maybeSingle();
    if (emailError) throw new Error(`Gagal memeriksa email: ${emailError.message}`);
    if (emailConflict?.invitation_status === "accepted") {
      throw new Error("Email ini sudah terdaftar sebagai desainer aktif.");
    }

    let targetTeamId: string | null = emailConflict?.id ?? null;
    if (emailConflict?.auth_user_id && !authUser) {
      throw new Error("Profil desainer ini sudah terhubung ke akun Supabase lain. Periksa email akun sebelum membuat ulang.");
    }
    if (authUser) {
      const { data: existingStaff, error: staffLookupError } = await service
        .from("jasa_design_staff")
        .select("user_id,role,is_active")
        .eq("user_id", authUser.id)
        .maybeSingle();
      if (staffLookupError) throw new Error(`Gagal memeriksa role akun: ${staffLookupError.message}`);
      if (!existingStaff || existingStaff.role !== "designer") {
        throw new Error("Email sudah digunakan akun Supabase lain. Gunakan email pemulihan yang belum terhubung ke akun lain.");
      }
      const { data: linkedTeam, error: linkedTeamError } = await service
        .from("design_team_members")
        .select("id,invitation_status")
        .eq("auth_user_id", authUser.id)
        .maybeSingle();
      if (linkedTeamError) throw new Error(`Gagal memeriksa profil desainer: ${linkedTeamError.message}`);
      if (linkedTeam?.invitation_status === "accepted") {
        throw new Error("Akun ini sudah aktif sebagai desainer. Gunakan menu pengelolaan akun untuk perubahan berikutnya.");
      }
      if (linkedTeam) {
        if (targetTeamId && targetTeamId !== linkedTeam.id) {
          throw new Error("Email dan akun Supabase mengarah ke dua profil desainer berbeda. Periksa data tim terlebih dahulu.");
        }
        targetTeamId = linkedTeam.id;
      }
      if (emailConflict?.auth_user_id && emailConflict.auth_user_id !== authUser.id) {
        throw new Error("Email ini sudah terhubung dengan profil desainer lain.");
      }
      const { data: updatedUser, error: updateAuthError } = await service.auth.admin.updateUserById(authUser.id, {
        password,
        email_confirm: true,
        user_metadata: { ...authUser.user_metadata, full_name: name, jasa_design_role: "designer" },
      });
      if (updateAuthError || !updatedUser?.user) throw new Error(`Password akun lama tidak dapat diperbarui: ${updateAuthError?.message ?? "Akun tidak ditemukan."}`);
      authUser = updatedUser.user;
    } else {
      const { data: created, error: createError } = await service.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: name, jasa_design_role: "designer" },
      });
      if (createError || !created?.user) throw new Error(`Akun Supabase gagal dibuat: ${createError?.message ?? "Tidak ada data akun."}`);
      authUser = created.user;
      createdAuthUserId = authUser.id;
    }

    const { error: staffSaveError } = await service.from("jasa_design_staff").upsert({
      user_id: authUser.id,
      username,
      recovery_email: email,
      role: "designer",
      display_name: name,
      is_active: active,
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id" });
    if (staffSaveError) throw new Error(`Data role desainer gagal disimpan: ${staffSaveError.message}`);

    const teamPayload = {
      auth_user_id: authUser.id,
      email,
      display_name: name,
      specialties,
      public_bio: publicBio,
      is_public: isPublic,
      is_active: active,
      max_concurrent_projects: capacity,
      invitation_status: "accepted",
      invitation_error: "",
      accepted_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    let teamSaveError: { message: string } | null = null;
    if (targetTeamId) {
      const { error } = await service.from("design_team_members").update(teamPayload).eq("id", targetTeamId);
      teamSaveError = error;
    } else {
      const { error } = await service.from("design_team_members").insert(teamPayload);
      teamSaveError = error;
    }
    if (teamSaveError) throw new Error(`Akun berhasil disiapkan, tetapi profil tim gagal disimpan: ${teamSaveError.message}`);

    revalidatePath("/jasa-desain/admin/tim");
    revalidatePath("/jasa-desain/admin/pesanan");
    revalidatePath("/jasa-desain/admin");
    return {
      success: true,
      message: active
        ? `Akun ${name} berhasil dibuat. Login menggunakan username ${username} dan password yang telah ditentukan. Email disimpan untuk pemulihan akun.`
        : `Akun ${name} berhasil dibuat, tetapi statusnya nonaktif. Aktifkan penerimaan penugasan sebelum desainer dapat login. Username: ${username}.`,
    };
  } catch (error) {
    // Avoid leaving an orphan Auth user when the profile write fails.
    if (createdAuthUserId) {
      try { await service.auth.admin.deleteUser(createdAuthUserId); } catch { /* best-effort cleanup */ }
    }
    return { success: false, message: error instanceof Error ? error.message : "Akun desainer gagal dibuat." };
  }
}
