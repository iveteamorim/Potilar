/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'imgs1.cdn-imobibrasil.com.br', pathname: '/imagens/imoveis/**' },
      { protocol: 'https', hostname: 'images.unsplash.com' },
      { protocol: 'https', hostname: 'images.pexels.com' },
      { protocol: 'https', hostname: 'picsum.photos' },
      { protocol: 'https', hostname: 'cdn.wimobr.com' },
      { protocol: 'https', hostname: 'mariadocarmo.victorbezerraimoveis.com.br', pathname: '/assets/**' },
      { protocol: 'https', hostname: 'victorbezerraimoveis.com.br', pathname: '/media/imoveis/**' },
      { protocol: 'https', hostname: 'victorbezerraimoveis.com.br', pathname: '/imoveis/**' },
      { protocol: 'https', hostname: 'mikjvwoynlvdywrostal.supabase.co' }
    ]
  }
};

export default nextConfig;
