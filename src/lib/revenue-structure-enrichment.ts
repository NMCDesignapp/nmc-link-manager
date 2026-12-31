export type RevenueStructureContext = {
  agentName?: string | null;
  chucVu?: string | null;
  ngayBatDau?: Date | string | null;
  maTVVTuyendung?: string | null;
  maBanNhom?: string | null;
  tenBanNhom?: string | null;
  maAD?: string | null;
  tenAD?: string | null;
  tenPhong?: string | null;
};

export type RevenueImportRow = Record<string, unknown>;
const text = (value: unknown) => String(value ?? '').trim();
const code = (value: unknown) => text(value).toUpperCase();
const present = (value: unknown) => text(value) !== '';

/** Fill only missing descriptive fields; KPI04 values remain authoritative. */
export function enrichRevenueRowFromStructure<T extends RevenueImportRow>(row: T, context?: RevenueStructureContext): T {
  if (!context || !code(row.agentCode)) return row;
  const fill = (key: string, value: unknown) => {
    if (!present(row[key]) && present(value)) row[key] = value;
  };
  fill('agentName', context.agentName);
  fill('position', context.chucVu);
  fill('chucVu2', context.chucVu);
  fill('ban', context.tenPhong);
  fill('nhom', context.tenBanNhom);
  fill('maNhom', context.maBanNhom);
  fill('maBanNhom', context.maBanNhom);
  fill('ad', context.tenAD || context.maAD);
  fill('recruiterCode', context.maTVVTuyendung);
  fill('maDaiLyTD', context.maTVVTuyendung);
  fill('startDate', context.ngayBatDau);
  fill('ngayBatDauLamViec', context.ngayBatDau);
  return row;
}

export function buildRevenueStructureLookup(
  tvvStruct: Array<{ agentCode: string; agentName: string; maBanNhom: string; chucVu: string; ngayBatDau: Date | null; maTVVTuyendung: string }>,
  banNhom: Array<{ maBanNhom: string; tenBanNhom: string; maAD: string }>,
  ads: Array<{ maAD: string; tenAD: string; maPhong: string }>,
  phong: Array<{ maPhong: string; tenPhong: string }>,
): Map<string, RevenueStructureContext> {
  const groups = new Map(banNhom.map(item => [code(item.maBanNhom), item]));
  const adMap = new Map(ads.map(item => [code(item.maAD), item]));
  const phongMap = new Map(phong.map(item => [code(item.maPhong), item]));
  const result = new Map<string, RevenueStructureContext>();
  for (const member of tvvStruct) {
    const group = groups.get(code(member.maBanNhom));
    const ad = group ? adMap.get(code(group.maAD)) : undefined;
    const office = ad ? phongMap.get(code(ad.maPhong)) : undefined;
    result.set(code(member.agentCode), {
      agentName: member.agentName, chucVu: member.chucVu, ngayBatDau: member.ngayBatDau,
      maTVVTuyendung: member.maTVVTuyendung, maBanNhom: group?.maBanNhom || member.maBanNhom,
      tenBanNhom: group?.tenBanNhom, maAD: ad?.maAD, tenAD: ad?.tenAD, tenPhong: office?.tenPhong,
    });
  }
  return result;
}
