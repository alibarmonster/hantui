"use client";

import dynamic from "next/dynamic";

/** Next bundles the root 404 into every page, so its animation code and component search load from their own file. */
export const NotFoundLoader = dynamic(() => import("./not-found-content").then((m) => m.NotFoundContent));
