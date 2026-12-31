export type ZonePhase = { z: number; d: number; shown: string; closes: string };

export const zones: Record<string, ZonePhase[]> = {
  erangel: [
    { z: 1, d: 4656, shown: "1:30", closes: "4:00–8:30" },
    { z: 2, d: 2561, shown: "8:30", closes: "9:30–11:30" },
    { z: 3, d: 1536, shown: "11:30", closes: "12:30–14:30" },
    { z: 4, d: 922, shown: "14:30", closes: "15:30–18:00" },
    { z: 5, d: 599, shown: "18:00", closes: "18:50–21:20" },
    { z: 6, d: 389, shown: "21:20", closes: "22:10–24:40" },
    { z: 7, d: 253, shown: "24:40", closes: "25:30–27:00" },
    { z: 8, d: 177, shown: "27:00", closes: "27:50–28:50" },
  ],  miramar: [
    { z: 1, d: 4656, shown: "1:30", closes: "4:00–8:30" },
    { z: 2, d: 2328, shown: "8:30", closes: "9:30–11:30" },
    { z: 3, d: 1513, shown: "11:30", closes: "12:30–14:30" },
    { z: 4, d: 1059, shown: "14:30", closes: "15:30–18:00" },
    { z: 5, d: 741, shown: "18:00", closes: "18:50–21:20" },
    { z: 6, d: 482, shown: "21:20", closes: "22:10–24:40" },
    { z: 7, d: 289, shown: "24:40", closes: "25:30–27:00" },
    { z: 8, d: 202, shown: "27:00", closes: "27:50–28:50" },
  ],
  rondo: [
    { z: 1, d: 4656, shown: "1:30", closes: "4:00–8:30" },
    { z: 2, d: 2328, shown: "8:30", closes: "9:30–11:30" },
    { z: 3, d: 1513, shown: "11:30", closes: "12:30–14:30" },
    { z: 4, d: 1059, shown: "14:30", closes: "15:30–18:00" },
    { z: 5, d: 741, shown: "18:00", closes: "18:50–21:20" },
    { z: 6, d: 482, shown: "21:20", closes: "22:10–24:40" },
    { z: 7, d: 289, shown: "24:40", closes: "25:30–27:00" },
    { z: 8, d: 202, shown: "27:00", closes: "27:50–28:50" },
  ],
};
