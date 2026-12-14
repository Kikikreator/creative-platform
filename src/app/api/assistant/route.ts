import { NextResponse } from "next/server";

function demoAnswer(message: string, context: { name?: string; role?: string; tasks?: Array<{ title: string; status: string; dueDate: string }>; programs?: Array<{ name: string; progress: number }> }) {
  const q = message.toLowerCase();
  const openTasks = (context.tasks || []).filter((t) => t.status !== "Selesai");
  const overdue = openTasks.filter((t) => t.dueDate < "2026-11-18");
  if (q.includes("tugas") || q.includes("pekerjaan")) {
    if (!openTasks.length) return `Halo ${context.name || "rekan Adzkia"}, saat ini tidak ada tugas aktif pada data demonstrasi yang dikirim ke asisten.`;
    return `Halo ${context.name || "rekan Adzkia"}. Berdasarkan data demo, ada ${openTasks.length} tugas yang belum selesai. ${overdue.length ? `${overdue.length} di antaranya melewati tenggat dan perlu ditindaklanjuti.` : "Belum ada tugas yang terdeteksi melewati tenggat pada daftar yang tersedia."} Prioritaskan tugas dengan status Terkendala atau deadline paling dekat, lalu perbarui progres dan catatan kendalanya di menu Tugas Saya.`;
  }
  if (q.includes("program") || q.includes("target")) {
    const items = (context.programs || []).map((p) => `${p.name} (${p.progress}%)`).join("; ");
    return `Ringkasan program pada data demonstrasi: ${items || "belum ada program yang tersedia"}. Untuk menjaga ketercapaian target, pastikan setiap kegiatan memiliki penanggung jawab, indikator hasil, dan tenggat yang jelas. Persentase progres sebaiknya diperbarui berdasarkan hasil yang dapat diverifikasi.`;
  }
  if (q.includes("laporan") || q.includes("mingguan") || q.includes("bulanan")) {
    return `Untuk menyiapkan laporan, buka menu Laporan dan gunakan ringkasan penyelesaian tugas, pekerjaan tertunda, serta progres program. Sertakan capaian, kendala, tindak lanjut, dan bukti pekerjaan. Catatan: jawaban ini menggunakan data demonstrasi, bukan data operasional resmi Yayasan Adzkia.`;
  }
  if (q.includes("kendala") || q.includes("terhambat")) {
    return `Jika pekerjaan terhambat, buka detail tugas lalu pilih status Terkendala. Jelaskan penyebab, dampak terhadap deadline, dan bantuan yang dibutuhkan. Koorsan akan melihat laporan kendala tersebut dan dapat menetapkan tindak lanjut. Hindari hanya menurunkan persentase progres tanpa memberi penjelasan.`;
  }
  return `Halo ${context.name || "rekan Adzkia"}. Saya ADZKIA AI Working Assistant dalam mode demonstrasi. Saya dapat membantu menjelaskan alur tugas, prioritas pekerjaan, program kerja, laporan, dan pelaporan kendala. Coba tanyakan: “Apa tugas saya yang perlu diprioritaskan hari ini?” atau “Bagaimana cara melaporkan kendala pekerjaan?”. Untuk jawaban AI generatif, hubungkan OPENAI_API_KEY pada file .env.local.`;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const message = String(body.message || "").trim();
    if (!message) return NextResponse.json({ reply: "Tuliskan pertanyaan terlebih dahulu.", mode: "demo" }, { status: 400 });

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ reply: demoAnswer(message, body.context || {}), mode: "demo" });
    }

    const model = process.env.OPENAI_MODEL || "gpt-4.1-mini";
    const context = body.context || {};
    const system = `Kamu adalah ADZKIA AI Working Assistant, asisten kerja internal untuk demonstrasi sistem ADZKIA ONEWORK. Jawab dalam Bahasa Indonesia yang jelas, ringkas, sopan, dan praktis. Bantu pengguna memahami tugas, program kerja, agenda, laporan, SOP, prioritas, dan kendala. Jangan mengarang kebijakan resmi Yayasan Adzkia. Jika data tidak tersedia, katakan bahwa data belum tersedia. Jelaskan bahwa data yang diberikan adalah data demonstrasi. Role pengguna: ${context.role || "unknown"}. Nama: ${context.name || "pengguna"}. Data tugas: ${JSON.stringify(context.tasks || [])}. Data program: ${JSON.stringify(context.programs || [])}.`;
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model, instructions: system, input: message, max_output_tokens: 450 })
    });
    if (!response.ok) {
      const errorText = await response.text();
      console.error("OpenAI API error:", errorText);
      return NextResponse.json({ reply: "Layanan AI belum dapat dihubungi. Periksa API key dan konfigurasi model, atau gunakan mode demonstrasi.", mode: "error" }, { status: 200 });
    }
    const data = await response.json();
    const reply = data.output_text || data.output?.flatMap((item: { content?: Array<{ text?: string }> }) => item.content || []).map((part: { text?: string }) => part.text || "").join("\n") || "Maaf, saya belum dapat menyusun jawaban.";
    return NextResponse.json({ reply, mode: "live" });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ reply: "Terjadi kesalahan saat memproses pertanyaan. Silakan coba kembali.", mode: "error" }, { status: 500 });
  }
}
