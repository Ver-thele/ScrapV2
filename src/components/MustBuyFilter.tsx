/** SAV-6 대분류 폴더 안 오른쪽 위 "무조건 살 것 보기" 체크박스. */
export function MustBuyFilter({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="mustbuy-filter">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>무조건 살 것 보기</span>
    </label>
  );
}
