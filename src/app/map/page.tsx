"use client";

import React, { Suspense } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";

const MapView = dynamic(() => import("@/components/MapView"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[calc(100vh-3.5rem)] items-center justify-center bg-slate-100">
      <div className="text-center">
        <div className="mx-auto h-9 w-9 animate-spin rounded-full border-4 border-blue-600 border-t-transparent" />
        <p className="mt-2 text-xs font-semibold text-slate-600">
          Memuat Peta Interaktif CartoDB...
        </p>
      </div>
    </div>
  ),
});

function MapInner() {
  const searchParams = useSearchParams();
  const initialAssetId = searchParams.get("asset");
  return <MapView initialAssetId={initialAssetId} />;
}

export default function MapPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm">Memuat peta...</div>}>
      <MapInner />
    </Suspense>
  );
}
