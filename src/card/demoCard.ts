import type { BusinessCard } from "./model";

/** Нийтийн вэбсайтаас авсан анхны карт. SQL seed-тэй ижил агуулга. Зөвхөн локал урьдчилсан харагдацад. */
export const DEMO_CARD: BusinessCard = {
  id: "00000000-0000-4000-8000-000000000001",
  slug: "erdenes-gan-tumur",
  full_name: "Эрдэнэс Ган Төмөр ХХК",
  job_title: "Магнетит нунтаг үйлдвэрлэгч",
  company: "Эрдэнэс Ган Төмөр ХХК",
  phone: "8801-9166",
  extra_phones: ["8520-5258", "9908-4178"],
  email: "erdenesgantumur@gmail.com",
  website: "https://www.erdenesgantumur.mn",
  address: "Дархан-Уул аймаг, Орхон сум, 2-р баг, Их булгийн хөндий 1-106 тоот",
  map_url:
    "https://www.google.com/maps/search/?api=1&query=%D0%94%D0%B0%D1%80%D1%85%D0%B0%D0%BD-%D0%A3%D1%83%D0%BB+%D0%B0%D0%B9%D0%BC%D0%B0%D0%B3%2C+%D0%9E%D1%80%D1%85%D0%BE%D0%BD+%D1%81%D1%83%D0%BC%2C+2-%D1%80+%D0%B1%D0%B0%D0%B3%2C+%D0%98%D1%85+%D0%B1%D1%83%D0%BB%D0%B3%D0%B8%D0%B9%D0%BD+%D1%85%D3%A9%D0%BD%D0%B4%D0%B8%D0%B9+1-106+%D1%82%D0%BE%D0%BE%D1%82",
  photo_path: null,
  logo_path: "/images/logo.svg",
  socials: [],
  is_published: true,
  is_default: true,
};
