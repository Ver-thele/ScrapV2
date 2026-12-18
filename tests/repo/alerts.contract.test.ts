import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { TriggerSchema } from "@/domain/alert";
import { createMemoryRepo } from "@/server/repo/memory";
import { createSupabaseRepo } from "@/server/repo/supabase";
import type { NewTrigger, Repo } from "@/server/repo/types";

// SPEC §11: 메모리 구현은 항상, Supabase 구현은 SUPABASE_TEST_URL이 있을 때만 같은 테스트를 돈다.
const impls: [string, () => Repo][] = [["memory", () => createMemoryRepo()]];
const testUrl = process.env.SUPABASE_TEST_URL;
const testKey = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY;
if (testUrl && testKey) {
  impls.push(["supabase", () => createSupabaseRepo({ url: testUrl, serviceRoleKey: testKey })]);
}

async function device(repo: Repo) {
  const id = randomUUID();
  await repo.devices.ensure(id);
  return id;
}

const trig = (date: string, notifyOn: string, title = "결혼식"): NewTrigger => ({ text: `${date} ${title}`, title, date, notifyOn });

describe.each(impls)("repo 계약: triggers·alert_dismissals (%s)", (_name, make) => {
  it("§5 넣은 일정을 그대로 읽는다(KST 달력 날짜 문자열, 도메인 스키마 통과), 날짜순", async () => {
    const repo = make();
    const d = await device(repo);
    const late = await repo.triggers.insert(d, trig("2026-12-20", "2026-12-13", "송년회"));
    const early = await repo.triggers.insert(d, trig("2026-12-09", "2026-12-02"));
    expect(TriggerSchema.parse(early)).toEqual(early);
    expect(early).toMatchObject({ title: "결혼식", date: "2026-12-09", notifyOn: "2026-12-02", dismissed: false });
    expect((await repo.triggers.list(d)).map((t) => t.id)).toEqual([early.id, late.id]);
  });

  it("SCH-4 확인·다시 보기·삭제", async () => {
    const repo = make();
    const d = await device(repo);
    const t = await repo.triggers.insert(d, trig("2026-12-09", "2026-12-02"));
    expect((await repo.triggers.setDismissed(d, t.id, true))?.dismissed).toBe(true);
    expect((await repo.triggers.setDismissed(d, t.id, false))?.dismissed).toBe(false);
    expect(await repo.triggers.remove(d, t.id)).toBe(true);
    expect(await repo.triggers.remove(d, t.id)).toBe(false);
    expect(await repo.triggers.list(d)).toEqual([]);
  });

  it("SCH-1 해석 결과(interpretation)를 저장하고 읽는다. 없으면 null", async () => {
    const repo = make();
    const d = await device(repo);
    const interpretation = {
      occasion: "캠핑",
      categories: [{ main: "취미·스포츠" as const, sub: "캠핑/아웃도어" }],
      keywords: ["텐트"],
      formality: [],
      styleTags: [],
    };
    const t = await repo.triggers.insert(d, { ...trig("2026-12-12", "2026-12-05", "캠핑"), interpretation });
    expect(t.interpretation).toEqual(interpretation);
    expect((await repo.triggers.list(d))[0]?.interpretation).toEqual(interpretation);
    const plain = await repo.triggers.insert(d, trig("2026-12-20", "2026-12-13"));
    expect(plain.interpretation ?? null).toBeNull();
  });

  it("SCH-5 날짜 고치기: date·notifyOn을 바꾸고, 다른 기기 일정은 null", async () => {
    const repo = make();
    const a = await device(repo);
    const b = await device(repo);
    const t = await repo.triggers.insert(a, trig("2026-12-09", "2026-12-02"));
    expect(await repo.triggers.setDate(b, t.id, "2026-12-20", "2026-12-13")).toBeNull();
    expect(await repo.triggers.setDate(a, "not-a-uuid", "2026-12-20", "2026-12-13")).toBeNull();
    expect(await repo.triggers.setDate(a, t.id, "2026-12-20", "2026-12-13")).toMatchObject({ date: "2026-12-20", notifyOn: "2026-12-13" });
  });

  it("기기 분리 다른 기기의 일정은 목록에 없고 확인·삭제도 안 된다(이상한 id도 null)", async () => {
    const repo = make();
    const a = await device(repo);
    const b = await device(repo);
    const t = await repo.triggers.insert(a, trig("2026-12-09", "2026-12-02"));
    expect(await repo.triggers.list(b)).toEqual([]);
    expect(await repo.triggers.setDismissed(b, t.id, true)).toBeNull();
    expect(await repo.triggers.remove(b, t.id)).toBe(false);
    expect(await repo.triggers.setDismissed(b, "not-a-uuid", true)).toBeNull();
    expect((await repo.triggers.list(a))[0]?.dismissed).toBe(false);
  });

  it("MB-4 확인 기록: 같은 키를 두 번 넣어도 하나, 기기마다 따로", async () => {
    const repo = make();
    const a = await device(repo);
    const b = await device(repo);
    const key = `mustbuy:${randomUUID()}:a:2026-12-05`;
    await repo.dismissals.add(a, key);
    await repo.dismissals.add(a, key);
    expect(await repo.dismissals.listKeys(a)).toEqual([key]);
    expect(await repo.dismissals.listKeys(b)).toEqual([]);
  });
});
