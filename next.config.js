/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'images.unsplash.com' },
      { protocol: 'https', hostname: 'images.pexels.com' },
      { protocol: 'https', hostname: 'picsum.photos' },
      { protocol: 'https', hostname: 'cdn.wimobr.com' },
      { protocol: 'https', hostname: 'victorbezerraimoveis.com.br', pathname: '/media/imoveis/**' },
      { protocol: 'https', hostname: 'victorbezerraimoveis.com.br', pathname: '/imoveis/**' },
      { protocol: 'https', hostname: 'mikjvwoynlvdywrostal.supabase.co' }
    ]
  }
};

export default nextConfig;
