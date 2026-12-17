import { z } from "zod";

export const JobInput = z.object({
  id: z.string().max(3000),
  source: z.string().max(200),
  title: z.string().max(500),
  company: z.string().max(500),
  location: z.string().max(500),
  remote: z.boolean(),
  url: z.string().max(3000),
  description: z.string().max(100_000),
  tags: z.array(z.string().max(200)).max(50),
  postedAt: z.string().max(100).optional(),
  salary: z.string().max(300).optional(),
});
