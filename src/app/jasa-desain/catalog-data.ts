export type DesignService = {
  id: string;
  name: string;
  slug: string;
  short_description: string;
  description: string;
  icon_key: string;
  sort_order: number;
  is_active: boolean;
};

export type DesignPackage = {
  id: string;
  service_id: string;
  name: string;
  slug: string;
  description: string;
  price: number | string;
  output_summary: string;
  estimated_days: number;
  free_revision_count: number;
  additional_revision_fee: number;
  deliverable_formats: string[];
  features: string[];
  is_featured: boolean;
  sort_order: number;
  is_active: boolean;
};

export const DEFAULT_DESIGN_SERVICES: DesignService[] = [
  {
    id: "default-social",
    name: "Social Media Design",
    slug: "social-media-design",
    short_description: "Feed, story, carousel, dan konten promosi.",
    description: "Desain konten media sosial untuk kebutuhan brand, bisnis, dan kampanye digital.",
    icon_key: "panels",
    sort_order: 1,
    is_active: true,
  },
  {
    id: "default-poster",
    name: "Poster & Flyer",
    slug: "poster-flyer",
    short_description: "Materi visual untuk acara, kampanye, dan promosi.",
    description: "Desain poster dan flyer untuk acara, promosi, pengumuman, dan kebutuhan komunikasi visual.",
    icon_key: "image",
    sort_order: 2,
    is_active: true,
  },
  {
    id: "default-banner",
    name: "Banner & Spanduk",
    slug: "banner-spanduk",
    short_description: "Desain media promosi digital maupun cetak.",
    description: "Desain banner, spanduk, backdrop, dan media promosi sesuai ukuran serta kebutuhan penggunaan.",
    icon_key: "megaphone",
    sort_order: 3,
    is_active: true,
  },
  {
    id: "default-logo",
    name: "Logo & Branding",
    slug: "logo-branding",
    short_description: "Identitas visual untuk usaha dan produk.",
    description: "Pengembangan logo dan elemen identitas visual sesuai karakter serta kebutuhan brand.",
    icon_key: "palette",
    sort_order: 4,
    is_active: true,
  },
  {
    id: "default-brochure",
    name: "Brosur & Katalog",
    slug: "brosur-katalog",
    short_description: "Materi informasi produk dan layanan.",
    description: "Desain brosur dan katalog untuk menyajikan informasi produk, layanan, maupun profil usaha.",
    icon_key: "book",
    sort_order: 5,
    is_active: true,
  },
  {
    id: "default-packaging",
    name: "Packaging & Label",
    slug: "packaging-label",
    short_description: "Desain kemasan dan label produk.",
    description: "Desain kemasan dan label dengan memperhatikan informasi produk, ukuran, dan kebutuhan produksi.",
    icon_key: "package",
    sort_order: 6,
    is_active: true,
  },
  {
    id: "default-invitation",
    name: "Undangan Digital",
    slug: "undangan-digital",
    short_description: "Undangan digital untuk acara dan kebutuhan personal.",
    description: "Desain undangan digital untuk acara keluarga, perayaan, maupun kegiatan resmi.",
    icon_key: "mail",
    sort_order: 7,
    is_active: true,
  },
];

export function formatIDR(value: number | string) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "Harga belum tersedia";
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function slugifyDesignName(value: string) {
  return value
    .toLocaleLowerCase("id-ID")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
