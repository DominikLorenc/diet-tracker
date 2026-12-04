export type WeightEntry = {
  id: string;
  userId: string;
  // UTC midnight of the logged day, e.g. "2026-12-04T00:00:00.000Z"
  date: string;
  weight: number;
  createdAt: string;
  updatedAt: string;
};

export type WeightFormData = {
  date: string;
  weight: number;
};
