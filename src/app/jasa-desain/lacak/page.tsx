import ProjectTrackForm from "./project-track-form";

export const metadata = {
  title: "Lacak Pesanan | Kiki Kreator Jasa Desain",
  description: "Masuk ke portal proyek menggunakan kode proyek dan nomor WhatsApp terdaftar.",
};

type Props = { searchParams: Promise<{ expired?: string }> };

export default async function TrackDesignProjectPage({ searchParams }: Props) {
  const params = await searchParams;
  return <ProjectTrackForm expired={params.expired === "1"} />;
}
