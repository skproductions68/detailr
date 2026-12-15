export const carOf = (b) => [b.vehicle_year, b.vehicle_make, b.vehicle_model].filter(Boolean).join(" ");
export const dayOf = (d) => (d ? new Date(d + "T00:00:00").toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }) : "");

