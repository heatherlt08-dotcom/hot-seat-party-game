import { BigScreenApp } from "@/components/BigScreenApp";

export default async function ScreenCodePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <BigScreenApp initialCode={code} />;
}
