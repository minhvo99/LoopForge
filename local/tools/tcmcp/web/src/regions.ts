export const PUBLIC_REGIONS: { id: string; name: string }[] = [
  { id: "ap-guangzhou", name: "Quảng Châu" },
  { id: "ap-shanghai", name: "Thượng Hải" },
  { id: "ap-nanjing", name: "Nam Kinh" },
  { id: "ap-beijing", name: "Bắc Kinh" },
  { id: "ap-chengdu", name: "Thành Đô" },
  { id: "ap-chongqing", name: "Trùng Khánh" },
  { id: "ap-hongkong", name: "Hồng Kông, Trung Quốc" },
  { id: "ap-singapore", name: "Singapore" },
  { id: "ap-tokyo", name: "Tokyo" },
  { id: "ap-seoul", name: "Seoul" },
  { id: "ap-bangkok", name: "Bangkok" },
  { id: "ap-jakarta", name: "Jakarta" },
  { id: "ap-mumbai", name: "Mumbai" },
  { id: "na-ashburn", name: "Virginia" },
  { id: "na-siliconvalley", name: "Thung lũng Silicon" },
  { id: "eu-frankfurt", name: "Frankfurt" },
  { id: "sa-saopaulo", name: "São Paulo" },
];

export function resolveRegions(remote?: { id: string; name: string }[]): { id: string; name: string }[] {
  return remote?.length ? remote : PUBLIC_REGIONS;
}
