import Link from "next/link";
import type { ReactNode } from "react";

export const pageLinkClass = "inline-flex min-h-11 items-center rounded-md px-3 py-2 text-blue-700 hover:underline focus-visible:outline-2 focus-visible:outline-blue-600";
export const pageButtonClass = "inline-flex min-h-11 items-center justify-center rounded-md bg-blue-600 px-4 py-2 text-white hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600";

export function PageShell({ children }: { children: ReactNode }) {
  return <div className="ui-workspace text-slate-900">
    <nav aria-label="ページのナビゲーション" className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-6">
        <Link href="/pages" className={`${pageLinkClass} text-xl font-bold`}>就活ノート</Link>
        <div className="flex flex-wrap gap-1"><Link href="/" className={pageLinkClass}>ホーム</Link><Link href="/pages" className={pageLinkClass}>ページ一覧</Link><Link href="/pages/new" className={pageLinkClass}>新規作成</Link></div>
      </div>
    </nav>
    <main id="main-content" className="ui-main space-y-6">{children}</main>
  </div>;
}

export function PageLoadError({ message, href }: { message: string; href: string }) {
  return <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-700"><p>{message}</p><Link href={href} className={pageLinkClass}>再読み込み</Link></div>;
}
