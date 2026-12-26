import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Le français est servi à l'adresse principale, sans « /fr ».
  rewrites: async () => [{ source: "/", destination: "/fr" }],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
