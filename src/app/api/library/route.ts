import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  resolveAuthenticatedUser,
  assertOwnership,
  unauthorizedResponse,
  forbiddenResponse,
} from "@/lib/api-auth";

function safeParseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function GET(req: Request) {
  try {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      return unauthorizedResponse();
    }

    const items = await prisma.libraryItem.findMany({
      where: { ownerId: authUser.id },
      orderBy: { savedAt: "desc" },
    });

    const parsed = items.map((item) => ({
      ...item,
      data: safeParseJson(item.data, {}),
      tags: safeParseJson(item.tags, []),
      savedAt: item.savedAt.toISOString(),
    }));

    return NextResponse.json({ success: true, items: parsed });
  } catch (error: any) {
    console.error("GET /api/library error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to fetch library" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      return unauthorizedResponse();
    }

    const body = await req.json();
    const { type, name, data, source, tags } = body;

    if (!type || !name) {
      return NextResponse.json(
        { success: false, error: "Type and name are required" },
        { status: 400 }
      );
    }

    const item = await prisma.libraryItem.create({
      data: {
        ownerId: authUser.id,
        type,
        name,
        data: JSON.stringify(data || {}),
        source: source || "Agix",
        tags: JSON.stringify(tags || []),
      },
    });

    return NextResponse.json({
      success: true,
      item: {
        ...item,
        data: data || {},
        tags: tags || [],
        savedAt: item.savedAt.toISOString(),
      },
    });
  } catch (error: any) {
    console.error("POST /api/library error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to save to library" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      return unauthorizedResponse();
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ success: false, error: "Missing id" }, { status: 400 });
    }

    const existing = await prisma.libraryItem.findUnique({ where: { id }, select: { ownerId: true } });
    if (!existing) {
      return NextResponse.json({ success: false, error: "Library item not found" }, { status: 404 });
    }
    if (!assertOwnership(existing.ownerId, authUser.id)) {
      return forbiddenResponse();
    }

    await prisma.libraryItem.delete({ where: { id } });
    return NextResponse.json({ success: true, message: "Item deleted" });
  } catch (error: any) {
    console.error("DELETE /api/library error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to delete item" },
      { status: 500 }
    );
  }
}
