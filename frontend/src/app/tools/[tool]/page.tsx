import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { productRepository } from "@/data/repositories/products";
import { TOOLS, type ToolId } from "@/data/tools";
import { AlternativesTool, FlagsTool, IngredientExplorer } from "@/features/tools/SkinTools";
import styles from "@/components/layout/Page.module.css";

type Props = { params: Promise<{ tool: string }> };

const TOOL_VIEWS = { ingredients: IngredientExplorer, alternatives: AlternativesTool, flags: FlagsTool } satisfies Record<ToolId, unknown>;

export const dynamicParams = false; // only the listed tools exist; any other path is a 404

export function generateStaticParams(): { tool: ToolId }[] {
  return TOOLS.map((tool) => ({ tool: tool.id }));
}

async function findTool(params: Props["params"]) {
  const { tool: id } = await params;
  return TOOLS.find((tool) => tool.id === id);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await findTool(params))?.title ?? "Tool not found" };
}

export default async function ToolPage({ params }: Props) {
  const tool = await findTool(params);
  if (!tool) notFound();
  const catalog = await productRepository.listDetails();
  const ToolView = TOOL_VIEWS[tool.id];
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <p>
          <Link href="/tools">All skin tools</Link>
        </p>
        <p className={styles.eyebrow}>Skin tools</p>
        <h1 className={styles.title}>{tool.title}</h1>
        <p className={styles.lede}>{tool.summary}</p>
        <p className={styles.notice}>
          <strong>Illustrative.</strong> Results come from partial, fictional example lists. They aren’t recommendations
          or a safety check, and they say nothing about your skin.
        </p>
      </header>
      <ToolView catalog={catalog} />
    </div>
  );
}
