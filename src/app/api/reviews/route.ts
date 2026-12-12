import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import crypto from "crypto";
import {
  resolveAuthenticatedUser,
  assertOwnership,
  unauthorizedResponse,
  forbiddenResponse,
} from "@/lib/api-auth";

export async function POST(req: Request) {
  try {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      return unauthorizedResponse();
    }

    const body = await req.json();
    const { projectId, directionId, name, description, notes, canvasItems } = body;

    if (!projectId || !directionId) {
      return NextResponse.json(
        { success: false, error: "projectId and directionId are required" },
        { status: 400 }
      );
    }

    // 0. Enforce ownership if project already exists; otherwise create owned by authUser
    const existingProject = await prisma.project
      .findUnique({ where: { id: projectId }, select: { id: true, ownerId: true } })
      .catch(() => null);

    if (existingProject) {
      if (!assertOwnership(existingProject.ownerId, authUser.id)) {
        return forbiddenResponse();
      }
    } else {
      await prisma.project
        .create({
          data: {
            id: projectId,
            ownerId: authUser.id,
            name: body.projectName || projectId,
            clientName: body.clientName || "Client",
            type: "Brand Identity",
          },
        })
        .catch(() => null);
    }

    // 1. Calculate next version number
    const count = await prisma.directionVersion.count({
      where: { projectId, directionId },
    });
    const versionNumber = count + 1;

    // 2. Create direction version
    const version = await prisma.directionVersion.create({
      data: {
        projectId,
        directionId,
        versionNumber,
        name: name || `Direction ${String(versionNumber).padStart(2, "0")}`,
        description: description || null,
        notes: notes || null,
        canvasItems: JSON.stringify(canvasItems || []),
        author: authUser.email || "Designer",
      },
    });

    // 3. Upsert unique secret share token
    const token = body.token || `rev_${crypto.randomBytes(12).toString("hex")}`;
    const existingShare = await prisma.reviewShare.findUnique({
      where: { token },
      select: { projectId: true },
    });
    if (existingShare && existingShare.projectId !== projectId) {
      return forbiddenResponse("Token belongs to another project");
    }

    const share = await prisma.reviewShare.upsert({
      where: { token },
      update: {
        projectId,
        directionId,
        accessLevel: body.accessLevel || "COMMENT",
        active: true,
      },
      create: {
        token,
        projectId,
        directionId,
        accessLevel: body.accessLevel || "COMMENT",
        active: true,
      },
    });

    // 4. Create review record with PUBLISHED status
    const review = await prisma.clientReview.create({
      data: {
        directionId,
        versionId: version.id,
        clientToken: token,
        status: "PUBLISHED",
      },
    });

    // 5. Log activity scoped to ownerId
    await prisma.activity.create({
      data: {
        ownerId: authUser.id,
        projectId,
        type: "published",
        title: `Published ${version.name}`,
        description: `Version ${versionNumber} published for client review`,
        user: authUser.email || "Designer",
      },
    });

    return NextResponse.json({
      success: true,
      version: {
        ...version,
        canvasItems: canvasItems || [],
      },
      share,
      review,
    });
  } catch (error: any) {
    console.error("POST /api/reviews error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to publish direction" },
      { status: 500 }
    );
  }
}
