import { useEffect, useState } from 'react'
import { imageUrl } from '../lib/api'

export default function RecipeImage({ path, alt, className }: { path: string | null; alt: string; className?: string }) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    if (path) imageUrl(path).then((u) => live && setSrc(u))
    else setSrc(null)
    return () => {
      live = false
    }
  }, [path])
  if (!src) return <div className={`img-placeholder ${className ?? ''}`} aria-hidden>🍽️</div>
  return <img src={src} alt={alt} className={className} loading="lazy" />
}
