import Link from "next/link";

const workspaceAreas = [
  {
    number: "01",
    title: "Журнал учеников",
    description: "Профили, целевые звуки и заметки логопеда в одном спокойном рабочем пространстве.",
    href: "/students",
    action: "Открыть журнал",
  },
  {
    number: "02",
    title: "Конструктор урока",
    description: "Ручной подбор слов, режим предъявления и критерий проверки для конкретного ребёнка.",
    href: "/lessons/new",
    action: "Собрать урок",
  },
  {
    number: "03",
    title: "Страница занятия",
    description: "Запись с микрофона, четыре понятных исхода и визуальная награда после успешной попытки.",
    href: "/lessons",
    action: "Открыть уроки",
  },
];

export default function Home() {
  return (
    <main className="dashboard-home">
      <section className="dashboard-hero" aria-labelledby="dashboard-title">
        <div>
          <p className="eyebrow">Рабочее место логопеда</p>
          <h1 id="dashboard-title">От индивидуального плана — к короткому занятию</h1>
          <p className="dashboard-hero__description">
            Каркас первого модуля для автоматизации звука «Р»: заведите ученика,
            выберите слова и сразу откройте игровое упражнение.
          </p>
          <div className="dashboard-hero__actions">
            <Link className="primary-link" href="/lessons/new">
              Создать урок
            </Link>
            <Link className="text-link" href="/students">
              Перейти к ученикам <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>

        <div className="dashboard-hero__note">
          <span className="dashboard-hero__note-index">MVP · 01</span>
          <p>Первый сценарий</p>
          <strong>Слово → речь → проверка → предмет оживает</strong>
          <small>
            В пробном занятии картинка оживает, когда модель узнаёт слово. Спорную попытку может зачесть взрослый.
          </small>
        </div>
      </section>

      <section className="workspace-section" aria-labelledby="workspace-title">
        <div className="section-heading">
          <p className="eyebrow">Готовый каркас</p>
          <h2 id="workspace-title">Три части одного процесса</h2>
        </div>

        <div className="workspace-grid">
          {workspaceAreas.map((area) => (
            <article className="workspace-card" key={area.number}>
              <span className="workspace-card__number">{area.number}</span>
              <h3>{area.title}</h3>
              <p>{area.description}</p>
              <Link href={area.href}>{area.action} →</Link>
            </article>
          ))}
        </div>
      </section>

      <section className="prototype-explainer" aria-labelledby="prototype-title">
        <div>
          <h2 id="prototype-title">Как модель слышит звук «р»?</h2>
        </div>
        <p>
          В словах «рыба», «корова» и «топор» звук стоит в разных позициях.
          Запишите слово и сравните свою оценку с транскрипцией в панели взрослого.{" "}
          <Link className="text-link" href="/lessons/speech-pilot">Открыть пробное занятие →</Link>
        </p>
      </section>
    </main>
  );
}
