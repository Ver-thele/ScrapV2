import Link from "next/link";
import type { GuideStep } from "@/lib/guide";
import { ReplayOnboardingButton } from "./Onboarding";

/** §8.11 GUIDE-2 번호 붙은 단계 목록, GUIDE-3 첫 실행 안내 다시 보기. */
export function GuideView({ steps }: { steps: GuideStep[] }) {
  return (
    <>
      <ol className="guide">
        {steps.map((s, i) => (
          <li key={s.id} className="guide__step" id={`guide-${s.id}`}>
            <span className="guide__num" aria-hidden="true">
              {i + 1}
            </span>
            <div className="guide__content">
              <h2 className="guide__title">{s.title}</h2>
              <p className="guide__body">{s.body}</p>
              {s.items ? (
                <ul className="guide__items">
                  {s.items.map((it) => (
                    <li key={it.label}>
                      <strong>{it.label}</strong> {it.text}
                    </li>
                  ))}
                </ul>
              ) : null}
              {s.link ? (
                <Link className="guide__link" href={s.link.href}>
                  {s.link.label} ›
                </Link>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
      <section className="card guide__replay" aria-labelledby="guide-replay-title">
        <h2 id="guide-replay-title" className="card__title">
          처음 안내
        </h2>
        <p className="card__desc">처음 열었을 때 본 슬라이드를 다시 볼 수 있어요.</p>
        <div className="card__actions">
          <ReplayOnboardingButton label="처음 안내 다시 보기" />
        </div>
      </section>
    </>
  );
}
