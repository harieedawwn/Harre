/** "hôm nay", "3 ngày trước", or the date when it is long ago */
const rel = new Intl.RelativeTimeFormat("vi", { numeric: "auto" });
export const when = (at: number) => {
  const day = (n: number) => new Date(n).setHours(0, 0, 0, 0);
  const d = Math.round((day(Date.now()) - day(at)) / 864e5);
  return d < 30 ? rel.format(-d, "day").toLocaleLowerCase("vi") : new Intl.DateTimeFormat("vi-VN", { day: "numeric", month: "numeric" }).format(at);
};
