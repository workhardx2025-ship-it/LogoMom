import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ЛогоМама",
    short_name: "ЛогоМама",
    description: "Игровые упражнения для автоматизации звуков.",
    start_url: "/",
    display: "standalone",
    background_color: "#fff8ed",
    theme_color: "#fff8ed",
    lang: "ru",
  };
}
