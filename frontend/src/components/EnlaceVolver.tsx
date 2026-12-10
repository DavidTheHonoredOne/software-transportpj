import { Link } from 'react-router'

export function EnlaceVolver({ a, children }: { a: string; children: string }) {
  return (
    <Link to={a} className="inline-flex items-center gap-1 text-[15px] font-bold text-azul hover:underline">
      ← {children}
    </Link>
  )
}
