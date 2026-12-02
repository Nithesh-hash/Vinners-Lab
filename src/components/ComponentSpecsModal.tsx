import React from 'react';
import {
  X,
  Package,
  Cpu,
  Radio,
  Layers,
  Zap,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';
import type { Component } from '@/types';
import {
  hasMissingQuantity,
  MASTER_INVENTORY_BY_ID,
  VERIFICATION_STATUS_META,
} from '@/data/masterInventory';

interface ComponentSpecsModalProps {
  component: Component | null;
  onClose: () => void;
  footerActions?: React.ReactNode;
  borrowTip?: string;
}

function getCategoryIcon(category: string) {
  const cat = (category || '').toLowerCase();
  if (cat.includes('micro') || cat.includes('board')) {
    return <Cpu className="w-5 h-5 text-indigo-500" />;
  }
  if (cat.includes('sensor')) {
    return <Radio className="w-5 h-5 text-emerald-500" />;
  }
  if (cat.includes('motor') || cat.includes('actuator') || cat.includes('power')) {
    return <Zap className="w-5 h-5 text-amber-500" />;
  }
  if (cat.includes('display') || cat.includes('comm') || cat.includes('wireless') || cat.includes('interface')) {
    return <Layers className="w-5 h-5 text-blue-500" />;
  }
  return <Package className="w-5 h-5 text-slate-500" />;
}

export default function ComponentSpecsModal({
  component,
  onClose,
  footerActions,
  borrowTip,
}: ComponentSpecsModalProps) {
  if (!component) return null;

  const masterRef = MASTER_INVENTORY_BY_ID[(component.code || component.id || '').toUpperCase()];
  const specs =
    component.specifications && Object.keys(component.specifications).length > 0
      ? component.specifications
      : masterRef?.specifications || {};
  const applications = component.applications?.length ? component.applications : masterRef?.applications;
  const operatingVoltage = component.operatingVoltage || masterRef?.operatingVoltage;
  const outputType = component.outputType || masterRef?.outputType;
  const communicationInterface =
    component.communicationInterface || masterRef?.communicationInterface;
  const compatibility = component.compatibility || masterRef?.compatibility;

  const missingQty = hasMissingQuantity(component);
  const avail = component.availableQuantity ?? 0;
  const total = component.totalQuantity ?? 0;
  const issued = component.issuedQuantity ?? Math.max(0, total - avail);
  const statusMeta = component.verificationStatus
    ? VERIFICATION_STATUS_META[component.verificationStatus]
    : null;

  return (
    <div
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl max-w-2xl w-full max-h-[92dvh] overflow-hidden flex flex-col shadow-2xl border border-slate-200 animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="p-4 sm:p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/60 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700 shadow-2xs shrink-0">
              {getCategoryIcon(component.category)}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-serif text-lg sm:text-2xl font-bold text-slate-900 tracking-tight">
                  {component.name}
                </h3>
                {(component.code || component.id) && (
                  <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200">
                    {component.code || component.id}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 font-medium tracking-wide">
                Category: {component.category}
                {component.storageLocation ? ` • ${component.storageLocation}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white border border-slate-200 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-colors cursor-pointer shadow-2xs shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-5 flex-1">
          {/* Photo Large Container */}
          <div className="w-full h-60 sm:h-72 bg-white border border-slate-200/80 rounded-2xl overflow-hidden flex items-center justify-center p-4 relative shadow-inner">
            {component.imageUrl ? (
              <img
                src={component.imageUrl}
                alt={component.name}
                className="w-full h-full object-contain"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = '/logo.png';
                }}
              />
            ) : (
              <div className="flex flex-col items-center justify-center text-slate-400 space-y-2">
                <Package className="w-16 h-16 stroke-1" />
                <span className="text-xs font-semibold">No product photo uploaded</span>
              </div>
            )}
            <div className="absolute top-3 right-3 px-3 py-1 rounded-full bg-white/95 backdrop-blur-xs text-xs font-bold text-slate-800 shadow-xs border border-slate-200 flex items-center gap-1.5">
              {missingQty ? (
                <>
                  <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                  <span>Pending Verification</span>
                </>
              ) : avail > 0 ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{avail} Units Available</span>
                </>
              ) : (
                <>
                  <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                  <span>Out of Stock</span>
                </>
              )}
            </div>
          </div>

          {/* Verification Alert Banner when applicable */}
          {(component.verificationNote ||
            component.quantityBreakdown ||
            component.active === false ||
            (statusMeta && component.verificationStatus !== 'verified')) && (
            <div className="p-3.5 rounded-2xl bg-amber-50/90 border border-amber-200 text-xs text-amber-900 space-y-1">
              <div className="flex items-center gap-2 flex-wrap font-bold">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>{statusMeta?.label || 'Verification Notice'}</span>
                {component.quantityBreakdown && (
                  <span className="font-mono text-[11px] bg-white px-2 py-0.5 rounded border border-amber-200">
                    Recorded sum: {component.quantityBreakdown}
                  </span>
                )}
              </div>
              {component.verificationNote && (
                <p className="text-amber-800 leading-relaxed pl-6">{component.verificationNote}</p>
              )}
            </div>
          )}

          {/* Overview */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Overview</h4>
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/70 text-slate-700 text-sm leading-relaxed whitespace-pre-wrap">
              {component.description || 'Standard laboratory hardware module.'}
            </div>
          </div>

          {/* Key Electrical & Interface Highlights (only where known) */}
          {(operatingVoltage || outputType || communicationInterface || compatibility) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {operatingVoltage && (
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Operating Voltage
                  </p>
                  <p className="text-xs font-semibold text-slate-900 mt-1">{operatingVoltage}</p>
                </div>
              )}
              {outputType && (
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Output Type
                  </p>
                  <p className="text-xs font-semibold text-slate-900 mt-1">{outputType}</p>
                </div>
              )}
              {communicationInterface && (
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Communication Interface
                  </p>
                  <p className="text-xs font-semibold text-slate-900 mt-1">
                    {communicationInterface}
                  </p>
                </div>
              )}
              {compatibility && (
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Compatibility
                  </p>
                  <p className="text-xs font-semibold text-slate-900 mt-1">{compatibility}</p>
                </div>
              )}
            </div>
          )}

          {/* Technical Specifications Table */}
          {Object.keys(specs).length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Technical Specifications
              </h4>
              <div className="rounded-2xl border border-slate-200/80 overflow-hidden divide-y divide-slate-100 bg-white">
                {Object.entries(specs).map(([key, val]) => (
                  <div
                    key={key}
                    className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                  >
                    <span className="font-semibold text-slate-500">{key}</span>
                    <span className="font-bold text-slate-900 sm:text-right">{val}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Applications */}
          {applications && applications.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Applications
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {applications.map((app) => (
                  <span
                    key={app}
                    className="px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-medium border border-slate-200/70"
                  >
                    {app}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Availability Breakdown */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Current Lab Stock Status
            </h4>
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-center">
                <p className="text-xs text-emerald-700 font-semibold">Available</p>
                <p className="text-xl sm:text-2xl font-extrabold text-emerald-800 mt-1">
                  {missingQty ? 'Unverified' : avail}
                </p>
                <p className="text-[10px] text-emerald-600 mt-0.5">Units in lab</p>
              </div>
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-center">
                <p className="text-xs text-amber-700 font-semibold">Issued</p>
                <p className="text-xl sm:text-2xl font-extrabold text-amber-800 mt-1">{issued}</p>
                <p className="text-[10px] text-amber-600 mt-0.5">Units on loan</p>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-center">
                <p className="text-xs text-slate-600 font-semibold">Total Lab Stock</p>
                <p className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-1">
                  {missingQty ? 'Pending' : total}
                </p>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  {component.quantityBreakdown
                    ? `Breakdown: ${component.quantityBreakdown}`
                    : `Threshold: ${component.lowStockThreshold ?? 2}`}
                </p>
              </div>
            </div>
          </div>

          {borrowTip && (
            <div className="p-4 rounded-2xl bg-brand-50/60 border border-brand-200/80 text-xs text-brand-900 space-y-1">
              <p className="font-bold flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-brand-600" />
                How to borrow this component at Vinner Lab
              </p>
              <p className="text-brand-800/80 leading-relaxed">{borrowTip}</p>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 sm:p-5 border-t border-slate-100 bg-slate-50/50 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            Close View
          </button>
          {footerActions}
        </div>
      </div>
    </div>
  );
}
