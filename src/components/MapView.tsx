"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { AuditedLead } from "@/types/lead";

interface MapViewProps {
  center: { lat: number; lng: number };
  leads: AuditedLead[];
  selectedPlaceId: string | null;
  onSelectLead: (lead: AuditedLead) => void;
}

function getMarkerColor(severity: AuditedLead["severity"]): string {
  if (severity === "critical") return "#ef4444";
  if (severity === "warning") return "#f59e0b";
  return "#22c55e";
}

function createPinIcon(lead: AuditedLead, isSelected: boolean): L.DivIcon {
  const color = getMarkerColor(lead.severity);
  const size = isSelected ? 34 : 26;
  const ring = isSelected ? "0 0 0 4px rgba(37,99,235,0.45)" : "0 2px 6px rgba(0,0,0,0.35)";

  return L.divIcon({
    className: "sitelift-pin",
    html: `<div style="
      width:${size}px;
      height:${size}px;
      border-radius:999px;
      background:${color};
      border:2.5px solid #ffffff;
      box-shadow:${ring};
      display:flex;
      align-items:center;
      justify-content:center;
      color:#ffffff;
      font-size:11px;
      font-weight:700;
      font-family:system-ui,sans-serif;
    ">${lead.badScore}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

export default function MapView({
  center,
  leads,
  selectedPlaceId,
  onSelectLead,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [center.lat, center.lng],
      zoom: 12,
      scrollWheelZoom: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layerGroup = layerGroupRef.current;
    if (!map || !layerGroup) return;

    layerGroup.clearLayers();

    if (leads.length === 0) {
      map.setView([center.lat, center.lng], 12);
      return;
    }

    const bounds = L.latLngBounds([]);

    leads.forEach((lead) => {
      const isSelected = lead.placeId === selectedPlaceId;
      const marker = L.marker([lead.lat, lead.lng], {
        icon: createPinIcon(lead, isSelected),
        zIndexOffset: isSelected ? 1000 : lead.badScore,
      });

      const issuesList =
        lead.issues.length > 0
          ? lead.issues
              .slice(0, 3)
              .map((i) => `<li>${i.label}</li>`)
              .join("")
          : "<li>Looks solid</li>";

      marker.bindPopup(
        `<div style="min-width:210px;font-family:system-ui,sans-serif;">
          <div style="font-weight:700;font-size:14px;margin-bottom:2px;">${lead.name}</div>
          <div style="font-size:12px;color:#475569;margin-bottom:6px;">
            Bad Score: <strong>${lead.badScore}/100</strong>
          </div>
          <div style="font-size:12px;margin-bottom:4px;">${lead.address}</div>
          ${lead.phone ? `<div style="font-size:12px;margin-bottom:4px;">Tel: ${lead.phone}</div>` : ""}
          <ul style="margin:6px 0 0 16px;padding:0;font-size:11px;color:#334155;">${issuesList}</ul>
        </div>`
      );

      marker.on("click", () => onSelectLead(lead));
      marker.addTo(layerGroup);
      bounds.extend([lead.lat, lead.lng]);
    });

    if (bounds.isValid() && !selectedPlaceId) {
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 14 });
    }
  }, [leads, center, selectedPlaceId, onSelectLead]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedPlaceId) return;
    const target = leads.find((l) => l.placeId === selectedPlaceId);
    if (target) {
      map.panTo([target.lat, target.lng], { animate: true });
    }
  }, [selectedPlaceId, leads]);

  return (
    <div
      ref={containerRef}
      className="h-[460px] w-full rounded-xl border border-slate-200 shadow-sm z-0"
    />
  );
}
