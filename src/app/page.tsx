import { BigScreenApp } from "@/components/BigScreenApp";
import { HotSeatApp } from "@/components/HotSeatApp";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ screen?: string }>;
}) {
  const params = await searchParams;
  if (params.screen) return <BigScreenApp initialCode={params.screen} />;
  return <HotSeatApp />;
}

