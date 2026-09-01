import Link from "next/link";

export function AppHeader() {
  return (
    <header className="app-header">
      <div className="app-header__inner">
        <Link className="brand" href="/" aria-label="ЛогоМама — главная">
          <span className="brand-mark" aria-hidden="true">
            Л
          </span>
          <span>ЛогоМама</span>
        </Link>

        <nav className="app-nav" aria-label="Основная навигация">
          <Link href="/">Обзор</Link>
          <Link href="/students">Ученики</Link>
          <Link href="/lessons">Уроки</Link>
          <Link className="app-nav__primary" href="/lessons/new">
            Создать урок
          </Link>
        </nav>
      </div>
    </header>
  );
}
