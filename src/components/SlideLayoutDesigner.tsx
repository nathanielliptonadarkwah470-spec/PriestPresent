import { useEffect, useRef, useState } from 'react';
import { X, RotateCw, Eye, EyeOff, Plus, Check, Grid } from 'lucide-react';
import type { LayoutBox, SlideKind, SlideTemplate } from '../types/presentation';

interface SlideLayoutDesignerProps {
  templates: SlideTemplate[];
  activeTemplateId: string;
  onSaveTemplate: (template: SlideTemplate) => void;
  onSelectTemplate: (templateId: string) => void;
  onClose: () => void;
}

type BoxKey = 'mainBox' | 'referenceBox' | 'logoBox' | 'clockBox';

const BOX_LABELS: Record<BoxKey, string> = {
  mainBox: 'Main Text Box',
  referenceBox: 'Reference / Subtitle',
  logoBox: 'Logo Overlay',
  clockBox: 'Clock Overlay',
};

export function SlideLayoutDesigner({
  templates,
  activeTemplateId,
  onSaveTemplate,
  onSelectTemplate,
  onClose,
}: SlideLayoutDesignerProps) {
  const initialTpl =
    templates.find((t) => t.id === activeTemplateId) ?? templates[0];
  const [draft, setDraft] = useState<SlideTemplate>(() => structuredClone(initialTpl));
  const [selectedBox, setSelectedBox] = useState<BoxKey>('mainBox');
  const [showSafeGuides, setShowSafeGuides] = useState(true);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [newName, setNewName] = useState('');
  const [savedNotice, setSavedNotice] = useState('');
  const stageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const found = templates.find((t) => t.id === activeTemplateId);
    if (found) {
      setDraft(structuredClone(found));
    }
  }, [activeTemplateId, templates]);

  const dragStateRef = useRef<{
    boxKey: BoxKey;
    mode: 'move' | 'resize';
    startX: number;
    startY: number;
    origBox: LayoutBox;
  } | null>(null);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const ds = dragStateRef.current;
      const stage = stageRef.current;
      if (!ds || !stage) return;
      const rect = stage.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const dxPct = ((e.clientX - ds.startX) / rect.width) * 100;
      const dyPct = ((e.clientY - ds.startY) / rect.height) * 100;

      const snap = (val: number) => (snapEnabled ? Math.round(val / 2) * 2 : Math.round(val));

      setDraft((prev) => {
        const box = { ...prev[ds.boxKey] };
        if (ds.mode === 'move') {
          let nextX = snap(Math.max(0, Math.min(100 - box.width, ds.origBox.x + dxPct)));
          let nextY = snap(Math.max(0, Math.min(100 - box.height, ds.origBox.y + dyPct)));
          // Snap center horizontally when near middle
          if (snapEnabled && Math.abs(nextX + box.width / 2 - 50) < 2) {
            nextX = Math.round(50 - box.width / 2);
          }
          box.x = nextX;
          box.y = nextY;
        } else {
          box.width = snap(Math.max(8, Math.min(100 - box.x, ds.origBox.width + dxPct)));
          box.height = snap(Math.max(5, Math.min(100 - box.y, ds.origBox.height + dyPct)));
        }
        return { ...prev, [ds.boxKey]: box };
      });
    };

    const onUp = () => {
      dragStateRef.current = null;
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [snapEnabled]);

  const startDrag = (boxKey: BoxKey, mode: 'move' | 'resize', e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    setSelectedBox(boxKey);
    dragStateRef.current = {
      boxKey,
      mode,
      startX: e.clientX,
      startY: e.clientY,
      origBox: { ...draft[boxKey] },
    };
  };

  const updateSelectedBox = (patch: Partial<LayoutBox>) => {
    setDraft((prev) => ({
      ...prev,
      [selectedBox]: { ...prev[selectedBox], ...patch },
    }));
  };

  const handleSaveCurrent = () => {
    onSaveTemplate(draft);
    setSavedNotice('Template updated');
    window.setTimeout(() => setSavedNotice(''), 2000);
  };

  const handleSaveAsNew = () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    const created: SlideTemplate = {
      ...structuredClone(draft),
      id: `tpl-${Date.now().toString(36)}`,
      name: trimmed,
    };
    onSaveTemplate(created);
    onSelectTemplate(created.id);
    setNewName('');
    setSavedNotice(`Saved "${trimmed}"`);
    window.setTimeout(() => setSavedNotice(''), 2000);
  };

  const currentBox = draft[selectedBox];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Slide Layout Designer"
      className="fixed inset-0 z-50 bg-[#070812]/85 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-6xl max-h-[92vh] flex flex-col rounded-2xl bg-[#181A32] border border-[#2F3363] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#2F3363] bg-[#0F1020]">
          <div className="flex items-center gap-4">
            <h2 className="text-base font-semibold text-[#EEF0FF]">
              Slide Layout Designer
            </h2>
            <select
              aria-label="Select template to edit"
              value={draft.id}
              onChange={(e) => {
                const chosen = templates.find((t) => t.id === e.target.value);
                if (chosen) {
                  setDraft(structuredClone(chosen));
                  onSelectTemplate(chosen.id);
                }
              }}
              className="bg-[#22254A] border border-[#2F3363] rounded-lg px-3 py-1.5 text-xs text-[#EEF0FF] focus:outline-none focus:border-[#7C6CFF]"
            >
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setShowSafeGuides((v) => !v)}
              className={`px-2.5 py-1.5 rounded-lg text-xs border transition-colors whitespace-nowrap ${
                showSafeGuides
                  ? 'bg-[#5B8CFF]/20 border-[#5B8CFF] text-[#EEF0FF]'
                  : 'bg-[#22254A] border-[#2F3363] text-[#9A9DC8]'
              }`}
            >
              Safe Guides
            </button>
            <button
              type="button"
              onClick={() => setSnapEnabled((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs border transition-colors whitespace-nowrap ${
                snapEnabled
                  ? 'bg-[#7C6CFF]/20 border-[#7C6CFF] text-[#EEF0FF]'
                  : 'bg-[#22254A] border-[#2F3363] text-[#9A9DC8]'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
              <span>Snap Grid</span>
            </button>
          </div>
          <div className="flex items-center gap-3">
            {savedNotice && (
              <span className="inline-flex items-center gap-1 text-xs text-[#5B8CFF]">
                <Check className="w-3.5 h-3.5" />
                {savedNotice}
              </span>
            )}
            <button
              type="button"
              onClick={handleSaveCurrent}
              className="px-3.5 py-1.5 rounded-lg bg-[#A76BFF] hover:bg-[#9456F0] text-white text-xs font-semibold transition-colors whitespace-nowrap"
            >
              Save Template
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Layout Designer"
              className="p-1.5 rounded-lg bg-[#22254A] hover:bg-[#2F3363] text-[#EEF0FF]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-y-auto">
          {/* Interactive 16:9 Canvas */}
          <div className="lg:col-span-8 p-6 flex items-center justify-center bg-[#0F1020]">
            <div
              ref={stageRef}
              className="relative w-full aspect-video rounded-xl overflow-hidden border border-[#2F3363] bg-gradient-to-br from-[#0F1836] via-[#1B224D] to-[#2B1B4C] select-none shadow-inner"
            >
              {/* Safe-area guides */}
              {showSafeGuides && (
                <>
                  <div
                    className="absolute border border-dashed border-[#5B8CFF]/45 pointer-events-none"
                    style={{ left: '5%', top: '5%', width: '90%', height: '90%' }}
                  />
                  <div
                    className="absolute border border-dashed border-[#A76BFF]/45 pointer-events-none"
                    style={{ left: '10%', top: '10%', width: '80%', height: '80%' }}
                  />
                  <div className="absolute left-1/2 top-0 bottom-0 w-px bg-[#5B8CFF]/20 pointer-events-none" />
                  <div className="absolute top-1/2 left-0 right-0 h-px bg-[#5B8CFF]/20 pointer-events-none" />
                </>
              )}

              {(Object.keys(BOX_LABELS) as BoxKey[]).map((key) => {
                const box = draft[key];
                if (!box.visible) return null;
                const isSelected = selectedBox === key;
                return (
                  <div
                    key={key}
                    onMouseDown={(e) => startDrag(key, 'move', e)}
                    style={{
                      left: `${box.x}%`,
                      top: `${box.y}%`,
                      width: `${box.width}%`,
                      height: `${box.height}%`,
                      transform: `rotate(${box.rotation}deg)`,
                    }}
                    className={`absolute cursor-move flex flex-col items-center justify-center rounded-lg border-2 transition-colors ${
                      isSelected
                        ? 'border-[#E154C7] bg-[#E154C7]/15 z-20'
                        : 'border-[#5B8CFF]/70 bg-[#5B8CFF]/10 z-10 hover:border-[#7C6CFF]'
                    }`}
                  >
                    <span className="text-[11px] font-semibold text-[#EEF0FF] bg-[#0F1020]/80 px-2 py-0.5 rounded pointer-events-none">
                      {BOX_LABELS[key]}
                    </span>
                    <span className="text-[10px] font-mono-tabular text-[#9A9DC8] mt-1 pointer-events-none">
                      {Math.round(box.x)}%, {Math.round(box.y)}% · {Math.round(box.width)}×
                      {Math.round(box.height)}%
                    </span>

                    {/* Resize Handle */}
                    <button
                      type="button"
                      aria-label={`Resize ${BOX_LABELS[key]}`}
                      onMouseDown={(e) => startDrag(key, 'resize', e)}
                      className="absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 rounded-sm bg-[#E154C7] border border-white cursor-nwse-resize"
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Box Inspector & Template Saving */}
          <div className="lg:col-span-4 border-l border-[#2F3363] p-5 space-y-5 bg-[#181A32]">
            <div>
              <h3 className="text-xs font-semibold text-[#9A9DC8] mb-2">
                Template Elements
              </h3>
              <div className="space-y-1.5">
                {(Object.keys(BOX_LABELS) as BoxKey[]).map((key) => {
                  const box = draft[key];
                  const active = selectedBox === key;
                  return (
                    <div
                      key={key}
                      className={`flex items-center justify-between px-3 py-2 rounded-lg border text-xs ${
                        active
                          ? 'bg-[#22254A] border-[#7C6CFF] text-[#EEF0FF]'
                          : 'bg-[#0F1020]/60 border-[#2F3363] text-[#9A9DC8]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedBox(key)}
                        className="flex-1 text-left font-medium"
                      >
                        {BOX_LABELS[key]}
                      </button>
                      <button
                        type="button"
                        aria-label={`Toggle ${BOX_LABELS[key]} visibility`}
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            [key]: { ...prev[key], visible: !prev[key].visible },
                          }))
                        }
                        className="p-1 hover:text-[#EEF0FF]"
                      >
                        {box.visible ? (
                          <Eye className="w-3.5 h-3.5 text-[#5B8CFF]" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5 text-[#9A9DC8]" />
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-[#2F3363] pt-4 space-y-3">
              <h3 className="text-xs font-semibold text-[#EEF0FF]">
                {BOX_LABELS[selectedBox]} Geometry
              </h3>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="text-[#9A9DC8]">X Position (%)</span>
                  <input
                    type="number"
                    min={0}
                    max={95}
                    value={Math.round(currentBox.x)}
                    onChange={(e) => updateSelectedBox({ x: Number(e.target.value) })}
                    className="w-full bg-[#0F1020] border border-[#2F3363] rounded-lg px-2.5 py-1.5 text-[#EEF0FF] font-mono-tabular"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#9A9DC8]">Y Position (%)</span>
                  <input
                    type="number"
                    min={0}
                    max={95}
                    value={Math.round(currentBox.y)}
                    onChange={(e) => updateSelectedBox({ y: Number(e.target.value) })}
                    className="w-full bg-[#0F1020] border border-[#2F3363] rounded-lg px-2.5 py-1.5 text-[#EEF0FF] font-mono-tabular"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#9A9DC8]">Width (%)</span>
                  <input
                    type="number"
                    min={8}
                    max={100}
                    value={Math.round(currentBox.width)}
                    onChange={(e) => updateSelectedBox({ width: Number(e.target.value) })}
                    className="w-full bg-[#0F1020] border border-[#2F3363] rounded-lg px-2.5 py-1.5 text-[#EEF0FF] font-mono-tabular"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#9A9DC8]">Height (%)</span>
                  <input
                    type="number"
                    min={5}
                    max={100}
                    value={Math.round(currentBox.height)}
                    onChange={(e) => updateSelectedBox({ height: Number(e.target.value) })}
                    className="w-full bg-[#0F1020] border border-[#2F3363] rounded-lg px-2.5 py-1.5 text-[#EEF0FF] font-mono-tabular"
                  />
                </label>
              </div>

              <label className="block space-y-1 text-xs">
                <div className="flex items-center justify-between text-[#9A9DC8]">
                  <span className="inline-flex items-center gap-1">
                    <RotateCw className="w-3.5 h-3.5" />
                    Rotation
                  </span>
                  <span className="font-mono-tabular text-[#EEF0FF]">
                    {currentBox.rotation}°
                  </span>
                </div>
                <input
                  type="range"
                  min={-25}
                  max={25}
                  value={currentBox.rotation}
                  onChange={(e) =>
                    updateSelectedBox({ rotation: Number(e.target.value) })
                  }
                  className="w-full accent-[#A76BFF]"
                />
              </label>

              <label className="block space-y-1 text-xs">
                <span className="text-[#9A9DC8]">Template Category</span>
                <select
                  value={draft.kind}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      kind: e.target.value as SlideKind,
                    }))
                  }
                  className="w-full bg-[#0F1020] border border-[#2F3363] rounded-lg px-2.5 py-1.5 text-[#EEF0FF]"
                >
                  <option value="lyrics">Lyrics</option>
                  <option value="scripture">Scripture</option>
                  <option value="announcement">Announcement</option>
                </select>
              </label>
            </div>

            <div className="border-t border-[#2F3363] pt-4 space-y-2">
              <label className="block text-xs text-[#9A9DC8]">
                Save as Named Template
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="e.g. Lyrics — Upper Third"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="flex-1 bg-[#0F1020] border border-[#2F3363] rounded-lg px-3 py-1.5 text-xs text-[#EEF0FF] placeholder:text-[#9A9DC8]/60"
                />
                <button
                  type="button"
                  onClick={handleSaveAsNew}
                  disabled={!newName.trim()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#5B8CFF] hover:bg-[#497AF0] disabled:opacity-40 text-white text-xs font-medium whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Save As</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
