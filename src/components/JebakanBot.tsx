/**
 * Isian jebakan untuk bot spam: tidak terlihat & tidak bisa difokus oleh manusia.
 * Bot yang mengisi semua kolom akan mengisinya, dan server diam-diam mengabaikan kirimannya.
 */
export function JebakanBot() {
  return (
    <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
      <label>
        Situs web
        <input id="situs_web" name="situs_web" type="text" tabIndex={-1} autoComplete="off" defaultValue="" />
      </label>
    </div>
  );
}

export function nilaiJebakan(): string {
  if (typeof document === "undefined") return "";
  return (document.getElementById("situs_web") as HTMLInputElement | null)?.value ?? "";
}
