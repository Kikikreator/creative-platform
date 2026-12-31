"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import type { DesignService } from "../catalog-data";
import styles from "./page.module.css";

const CUSTOM_OPTION_VALUE = "__custom__";

type Props = {
  services: DesignService[];
};

export default function CustomCategoryPicker({ services }: Props) {
  const router = useRouter();
  const [selected, setSelected] = useState("");
  const [customTitle, setCustomTitle] = useState("");
  const [error, setError] = useState("");

  const isFreeCustom = selected === CUSTOM_OPTION_VALUE || services.length === 0;

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (isFreeCustom) {
      const cleaned = customTitle.trim();
      if (cleaned.length < 2) {
        setError("Tuliskan jenis desain yang kamu butuhkan minimal 2 karakter.");
        return;
      }
      router.push(`/jasa-desain/desain-custom?custom=${encodeURIComponent(cleaned)}`);
      return;
    }

    if (!selected) {
      setError("Pilih kategori desain atau pilih opsi tulis sendiri.");
      return;
    }

    router.push(`/jasa-desain/desain-custom?service=${encodeURIComponent(selected)}`);
  }

  return (
    <form onSubmit={handleSubmit} className={styles.form}>
      {services.length > 0 && (
        <>
          <label htmlFor="custom-service">
            Kategori desain <span>*</span>
          </label>
          <select
            name="service"
            id="custom-service"
            required
            value={selected}
            onChange={(event) => {
              setSelected(event.target.value);
              setError("");
            }}
          >
            <option value="" disabled>
              Pilih kategori desain
            </option>
            {services.map((item) => (
              <option value={item.slug} key={item.id}>
                {item.name}
              </option>
            ))}
            <option value={CUSTOM_OPTION_VALUE}>
              Lainnya — tulis jenis desain sendiri
            </option>
          </select>
        </>
      )}

      {isFreeCustom && (
        <div className={styles.customInputWrap}>
          <label htmlFor="custom-design-title">
            Jenis desain yang dibutuhkan <span>*</span>
          </label>
          <input
            id="custom-design-title"
            type="text"
            value={customTitle}
            onChange={(event) => {
              setCustomTitle(event.target.value);
              setError("");
            }}
            placeholder="Contoh: Single Feed Instagram, Desain Menu Kafe, Kemasan Kopi..."
            maxLength={120}
            required
            className={styles.textInput}
          />
          <small className={styles.fieldHint}>
            Bebas isi jenis desain di luar layanan yang tersedia.
          </small>
        </div>
      )}

      {error && (
        <div className={styles.notice} role="alert">
          {error}
        </div>
      )}

      <button type="submit" className={styles.button}>
        Isi brief desain <ArrowRight size={17} />
      </button>
    </form>
  );
}
