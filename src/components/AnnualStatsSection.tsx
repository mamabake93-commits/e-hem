import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Check, Download, Pencil, X } from 'lucide-react';
import {
  ANNUAL_STAT_YEARS,
  type AnnualStatYearEntry,
  type AnnualStatsRecord,
} from '../types';
import {
  createEmptyAnnualStatEntry,
  saveAnnualStats,
} from '../lib/dataService';
import { exportAnnualStatChartImage } from '../lib/exportChartImage';

interface AnnualStatsSectionProps {
  annualStats: AnnualStatsRecord | null;
  lang: 'bm' | 'en';
  canEdit: boolean;
  onSaved: (record: AnnualStatsRecord) => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

type StatFieldKey = keyof AnnualStatYearEntry;

interface StatSeriesConfig {
  key: StatFieldKey;
  label: string;
  labelEn: string;
  shortLabel: string;
  shortLabelEn: string;
  color: string;
}

interface StatBoxConfig {
  id: string;
  num: string;
  title: string;
  titleEn: string;
  accentBar: string;
  badgeCls: string;
  series: StatSeriesConfig[];
}

const CHART_YEARS = [...ANNUAL_STAT_YEARS].reverse(); // 2023 -> 2027 chronologically

const STAT_BOXES: StatBoxConfig[] = [
  {
    id: 'kemasukan',
    num: '1',
    title: 'Jumlah Kemasukan MBPK',
    titleEn: 'Total MBPK Enrolment Intake',
    accentBar: 'bg-emerald-600',
    badgeCls: 'bg-emerald-600 text-white',
    series: [
      {
        key: 'kemasukan',
        label: 'Kemasukan MBPK',
        labelEn: 'MBPK Intake',
        shortLabel: 'Kemasukan',
        shortLabelEn: 'Intake',
        color: '#0E5A36',
      },
    ],
  },
  {
    id: 'daftar_tamat',
    num: '2',
    title: 'Data Murid Daftar Masuk & Murid Tamat Sekolah',
    titleEn: 'Student Admissions & Graduates',
    accentBar: 'bg-teal-600',
    badgeCls: 'bg-teal-600 text-white',
    series: [
      {
        key: 'daftarMasuk',
        label: 'Daftar Masuk',
        labelEn: 'Admitted',
        shortLabel: 'Daftar Masuk',
        shortLabelEn: 'Admitted',
        color: '#0D9488',
      },
      {
        key: 'tamatSekolah',
        label: 'Tamat Sekolah',
        labelEn: 'Graduated',
        shortLabel: 'Tamat Sekolah',
        shortLabelEn: 'Graduated',
        color: '#E11D48',
      },
    ],
  },
  {
    id: 'jantina',
    num: '3',
    title: 'Bilangan MBPK Mengikut Jantina',
    titleEn: 'MBPK Students by Gender',
    accentBar: 'bg-blue-600',
    badgeCls: 'bg-blue-600 text-white',
    series: [
      {
        key: 'lelaki',
        label: 'Lelaki',
        labelEn: 'Male',
        shortLabel: 'Lelaki',
        shortLabelEn: 'Male',
        color: '#2563EB',
      },
      {
        key: 'perempuan',
        label: 'Perempuan',
        labelEn: 'Female',
        shortLabel: 'Perempuan',
        shortLabelEn: 'Female',
        color: '#DB2777',
      },
    ],
  },
  {
    id: 'guru_ppm',
    num: '4',
    title: 'Bilangan Guru & PPM',
    titleEn: 'Teachers & Student Management Assistants (PPM)',
    accentBar: 'bg-indigo-600',
    badgeCls: 'bg-indigo-600 text-white',
    series: [
      {
        key: 'guruLelaki',
        label: 'Guru Lelaki',
        labelEn: 'Male Teachers',
        shortLabel: 'Guru (L)',
        shortLabelEn: 'Teacher (M)',
        color: '#4F46E5',
      },
      {
        key: 'guruPerempuan',
        label: 'Guru Perempuan',
        labelEn: 'Female Teachers',
        shortLabel: 'Guru (P)',
        shortLabelEn: 'Teacher (F)',
        color: '#9333EA',
      },
      {
        key: 'ppm',
        label: 'PPM',
        labelEn: 'PPM',
        shortLabel: 'PPM',
        shortLabelEn: 'PPM',
        color: '#D97706',
      },
    ],
  },
  {
    id: 'pasm',
    num: '5',
    title: 'Bilangan Murid Tamat PASM',
    titleEn: 'PASM Completed Students',
    accentBar: 'bg-sky-600',
    badgeCls: 'bg-sky-600 text-white',
    series: [
      {
        key: 'tamatPasm',
        label: 'Tamat PASM',
        labelEn: 'PASM Completed',
        shortLabel: 'Tamat PASM',
        shortLabelEn: 'PASM Done',
        color: '#0284C7',
      },
    ],
  },
];

function buildNormalizedYears(
  source: AnnualStatsRecord | null
): Record<string, AnnualStatYearEntry> {
  const result: Record<string, AnnualStatYearEntry> = {};
  for (const yr of ANNUAL_STAT_YEARS) {
    const key = String(yr);
    const raw = source?.years?.[key];
    result[key] = {
      ...createEmptyAnnualStatEntry(),
      ...(raw || {}),
    };
  }
  return result;
}

interface GlassBarProps {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  fill?: string;
  gradId: string;
}

const GlassBarShape: React.FC<GlassBarProps> = ({
  x = 0,
  y = 0,
  width = 0,
  height = 0,
  fill = '#0E5A36',
  gradId,
}) => {
  if (!height || height <= 0 || !width || width <= 0) return null;
  const r = Math.min(8, width / 2, height / 2);
  const path = [
    `M ${x},${y + height}`,
    `L ${x},${y + r}`,
    `Q ${x},${y} ${x + r},${y}`,
    `L ${x + width - r},${y}`,
    `Q ${x + width},${y} ${x + width},${y + r}`,
    `L ${x + width},${y + height}`,
    'Z',
  ].join(' ');

  const sheenW = Math.max(2, width * 0.28);
  const sheenH = Math.max(0, height - r - 3);

  return (
    <g>
      {/* Translucent tinted glass body */}
      <path
        d={path}
        fill={`url(#${gradId})`}
        stroke="rgba(255,255,255,0.85)"
        strokeWidth={1.1}
      />
      {/* Tinted hairline outer rim for crisp glass edge */}
      <path
        d={path}
        fill="none"
        stroke={fill}
        strokeOpacity={0.42}
        strokeWidth={0.8}
      />
      {/* Vertical glossy left-side specular reflection */}
      {sheenH > 4 && (
        <rect
          x={x + 2.5}
          y={y + r * 0.65}
          width={sheenW}
          height={sheenH}
          rx={sheenW / 2}
          fill={`url(#sheen_${gradId})`}
          opacity={0.75}
        />
      )}
      {/* Bright top glass bevel cap */}
      <line
        x1={x + r * 0.75}
        y1={y + 1.2}
        x2={x + width - r * 0.75}
        y2={y + 1.2}
        stroke="rgba(255,255,255,0.92)"
        strokeWidth={1.6}
        strokeLinecap="round"
      />
    </g>
  );
};

export const AnnualStatsSection: React.FC<AnnualStatsSectionProps> = ({
  annualStats,
  lang,
  canEdit,
  onSaved,
  onToast,
}) => {
  const isEn = lang === 'en';
  const savedYears = React.useMemo(
    () => buildNormalizedYears(annualStats),
    [annualStats]
  );

  const [editingBoxId, setEditingBoxId] = React.useState<string | null>(null);
  const [draftYears, setDraftYears] = React.useState<Record<string, AnnualStatYearEntry>>(savedYears);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!editingBoxId) {
      setDraftYears(savedYears);
    }
  }, [savedYears, editingBoxId]);

  const startEdit = (boxId: string) => {
    setDraftYears(buildNormalizedYears(annualStats));
    setEditingBoxId(boxId);
  };

  const cancelEdit = () => {
    setDraftYears(savedYears);
    setEditingBoxId(null);
  };

  const updateCell = (year: number, field: StatFieldKey, rawVal: string) => {
    const key = String(year);
    const parsed = rawVal === '' ? 0 : Math.max(0, Math.min(5000, Math.round(Number(rawVal) || 0)));
    setDraftYears((prev) => ({
      ...prev,
      [key]: {
        ...(prev[key] || createEmptyAnnualStatEntry()),
        [field]: parsed,
      },
    }));
  };

  const handleExportImage = (box: StatBoxConfig, format: 'png' | 'jpg') => {
    const activeData = editingBoxId === box.id ? draftYears : savedYears;
    const boxTitle = isEn ? box.titleEn : box.title;
    try {
      exportAnnualStatChartImage({
        num: box.num,
        title: boxTitle,
        chartYears: [...CHART_YEARS],
        tableYears: [...ANNUAL_STAT_YEARS],
        series: box.series.map((s) => ({
          label: isEn ? s.labelEn : s.label,
          shortLabel: isEn ? s.shortLabelEn : s.shortLabel,
          color: s.color,
          values: CHART_YEARS.map(
            (yr) => (activeData[String(yr)] || createEmptyAnnualStatEntry())[s.key] || 0
          ),
          tableValues: ANNUAL_STAT_YEARS.map(
            (yr) => (activeData[String(yr)] || createEmptyAnnualStatEntry())[s.key] || 0
          ),
        })),
        format,
      });
      onToast(
        isEn
          ? `Chart "${boxTitle}" downloaded as ${format.toUpperCase()}.`
          : `Graf "${boxTitle}" dimuat turun sebagai ${format.toUpperCase()}.`,
        'success'
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : isEn
          ? 'Failed to download chart image.'
          : 'Gagal memuat turun gambar graf.';
      onToast(msg, 'error');
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const saved = await saveAnnualStats(draftYears);
      onSaved(saved);
      setEditingBoxId(null);
      onToast(
        isEn
          ? 'Annual statistics saved successfully.'
          : 'Data statistik tahunan berjaya disimpan.',
        'success'
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : isEn
          ? 'Failed to save data.'
          : 'Gagal menyimpan data.';
      onToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="space-y-3" aria-label="Statistik Tahunan PPKI 2023 hingga 2027">
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-0.5">
        <h2 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">
          {isEn ? 'Annual PPKI Data (2027 – 2023)' : 'Data Tahunan PPKI (2027 – 2023)'}
        </h2>
        <span className="text-[11px] sm:text-xs text-slate-500 whitespace-nowrap">
          {canEdit
            ? isEn
              ? 'Click Edit on each box to update manually'
              : 'Klik Edit pada setiap kotak untuk kemas kini manual'
            : isEn
            ? '5-year glass bar chart view'
            : 'Paparan graf bar kaca 5 tahun'}
        </span>
      </div>

      <div className="flex flex-col gap-3">
        {STAT_BOXES.map((box) => {
          const isEditing = editingBoxId === box.id;
          const activeData = isEditing ? draftYears : savedYears;
          const chartData = CHART_YEARS.map((yr) => {
            const entry = activeData[String(yr)] || createEmptyAnnualStatEntry();
            const row: Record<string, string | number> = { year: String(yr) };
            for (const s of box.series) {
              row[s.key] = entry[s.key] || 0;
            }
            return row;
          });

          const primaryColor = box.series[0]?.color || '#0E5A36';
          const secondaryColor = box.series[1]?.color || primaryColor;

          return (
            <div
              key={box.id}
              className="rounded-2xl overflow-hidden border border-white/80 bg-white/75 backdrop-blur-md shadow-[0_8px_24px_-12px_rgba(15,23,42,0.18),inset_0_1px_0_rgba(255,255,255,0.9)]"
            >
              <div className={`h-1 w-full ${box.accentBar}`} />

              {/* Box Header */}
              <div className="px-4 py-2.5 border-b border-slate-200/60 flex flex-wrap items-center justify-between gap-2 bg-white/60 backdrop-blur-sm">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-6 h-6 rounded-lg text-xs font-bold inline-flex items-center justify-center shrink-0 shadow-xs ${box.badgeCls}`}
                  >
                    {box.num}
                  </span>
                  <h3 className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                    {isEn ? box.titleEn : box.title}
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  {/* Legend */}
                  <div className="hidden sm:flex items-center gap-2.5 text-[11px] text-slate-600">
                    {box.series.map((s) => (
                      <span key={s.key} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0 border border-white/90 shadow-xs"
                          style={{
                            background: `linear-gradient(135deg, ${s.color}dd, ${s.color}70)`,
                          }}
                        />
                        {isEn ? s.labelEn : s.label}
                      </span>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleExportImage(box, 'png')}
                      title={`Muat turun graf ${box.title} (PNG)`}
                      className="inline-flex items-center justify-center gap-1 h-7 px-2 rounded-lg text-[11px] font-semibold text-teal-900 bg-teal-50/90 hover:bg-teal-100 border border-teal-200/80 shadow-xs transition-colors whitespace-nowrap"
                    >
                      <Download className="w-3 h-3 shrink-0" />
                      PNG
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportImage(box, 'jpg')}
                      title={`Muat turun graf ${box.title} (JPG)`}
                      className="inline-flex items-center justify-center gap-1 h-7 px-2 rounded-lg text-[11px] font-semibold text-amber-900 bg-amber-50/90 hover:bg-amber-100 border border-amber-200/80 shadow-xs transition-colors whitespace-nowrap"
                    >
                      <Download className="w-3 h-3 shrink-0" />
                      JPG
                    </button>

                    {canEdit && (
                      <>
                        {isEditing ? (
                          <>
                            <button
                              type="button"
                              onClick={handleSave}
                              disabled={saving}
                              className="inline-flex items-center justify-center gap-1 h-7 px-2.5 rounded-lg text-[11px] font-semibold text-white bg-[#0E5A36] hover:bg-[#0B472B] disabled:opacity-60 transition-colors whitespace-nowrap"
                            >
                              <Check className="w-3.5 h-3.5 shrink-0" />
                              {saving
                                ? isEn
                                  ? 'Saving...'
                                  : 'Simpan...'
                                : isEn
                                ? 'Save'
                                : 'Simpan'}
                            </button>
                            <button
                              type="button"
                              onClick={cancelEdit}
                              disabled={saving}
                              className="inline-flex items-center justify-center gap-1 h-7 px-2.5 rounded-lg text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors whitespace-nowrap"
                            >
                              <X className="w-3.5 h-3.5 shrink-0" />
                              {isEn ? 'Cancel' : 'Batal'}
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => startEdit(box.id)}
                            className="inline-flex items-center justify-center gap-1 h-7 px-2.5 rounded-lg text-[11px] font-semibold text-slate-800 bg-white/80 hover:bg-white border border-slate-200/80 shadow-xs transition-colors whitespace-nowrap"
                          >
                            <Pencil className="w-3 h-3 shrink-0" />
                            Edit
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Box Body: Compact 5-Year Table (Left) + Frosted Glass Bar Chart (Right) */}
              <div className="p-3 sm:p-4 grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-center bg-gradient-to-br from-white/70 via-slate-50/40 to-white/60">
                {/* Manual Data Table: 2027, 2026, 2025, 2024, 2023 */}
                <div className="lg:col-span-5 overflow-x-auto">
                  <table className="w-full text-[11px] sm:text-xs border-collapse rounded-xl overflow-hidden bg-white/75 backdrop-blur-xs shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
                    <thead>
                      <tr className="bg-slate-100/70 text-slate-600">
                        <th className="py-1.5 px-2 text-left font-semibold border border-slate-200/80 whitespace-nowrap">
                          {isEn ? 'Item' : 'Perkara'}
                        </th>
                        {ANNUAL_STAT_YEARS.map((yr) => (
                          <th
                            key={yr}
                            className="py-1.5 px-1.5 text-center font-mono font-semibold border border-slate-200/80 whitespace-nowrap w-[52px]"
                          >
                            {yr}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {box.series.map((s) => (
                        <tr key={s.key} className="hover:bg-white/90 transition-colors">
                          <td className="py-1.5 px-2 font-medium text-slate-800 border border-slate-200/80 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5">
                              <span
                                className="w-2.5 h-2.5 rounded-xs shrink-0 border border-white shadow-xs"
                                style={{
                                  background: `linear-gradient(135deg, ${s.color}e0, ${s.color}65)`,
                                }}
                              />
                              {isEn ? s.shortLabelEn : s.shortLabel}
                            </span>
                          </td>
                          {ANNUAL_STAT_YEARS.map((yr) => {
                            const val =
                              (activeData[String(yr)] || createEmptyAnnualStatEntry())[s.key] || 0;
                            return (
                              <td
                                key={yr}
                                className="py-1 px-1 text-center font-mono tabular-nums border border-slate-200/80"
                              >
                                {isEditing ? (
                                  <input
                                    type="number"
                                    min={0}
                                    max={5000}
                                    inputMode="numeric"
                                    value={val === 0 ? '' : String(val)}
                                    placeholder="0"
                                    onChange={(e) => updateCell(yr, s.key, e.target.value)}
                                    className="w-11 h-7 text-center text-xs font-mono font-semibold rounded-md border border-slate-300 focus:border-[#0E5A36] focus:outline-none bg-white"
                                  />
                                ) : (
                                  <span className="font-semibold text-slate-900">{val}</span>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Live Frosted Glass Bar Chart: 2023 -> 2027 */}
                <div className="lg:col-span-7 relative rounded-xl p-2.5 pt-3 overflow-hidden border border-white/90 bg-gradient-to-br from-white/75 via-slate-50/45 to-white/65 backdrop-blur-md shadow-[inset_0_1px_1px_rgba(255,255,255,0.95),0_8px_20px_-10px_rgba(15,23,42,0.16)]">
                  {/* Soft ambient color glow behind glass bars */}
                  <div
                    className="pointer-events-none absolute -top-10 -left-10 w-40 h-40 rounded-full blur-2xl opacity-20"
                    style={{ backgroundColor: primaryColor }}
                    aria-hidden="true"
                  />
                  <div
                    className="pointer-events-none absolute -bottom-10 -right-8 w-44 h-44 rounded-full blur-2xl opacity-15"
                    style={{ backgroundColor: secondaryColor }}
                    aria-hidden="true"
                  />
                  {/* Subtle diagonal window sheen across the chart glass */}
                  <div
                    className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-transparent via-white/35 to-white/10"
                    aria-hidden="true"
                  />

                  <div className="relative h-36 sm:h-40 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartData} margin={{ top: 8, right: 10, left: -20, bottom: 0 }}>
                        <defs>
                          {box.series.map((s) => {
                            const gradId = `glass_${box.id}_${s.key}`;
                            return (
                              <React.Fragment key={gradId}>
                                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="0%" stopColor={s.color} stopOpacity={0.82} />
                                  <stop offset="45%" stopColor={s.color} stopOpacity={0.55} />
                                  <stop offset="100%" stopColor={s.color} stopOpacity={0.22} />
                                </linearGradient>
                                <linearGradient id={`sheen_${gradId}`} x1="0" y1="0" x2="1" y2="0">
                                  <stop offset="0%" stopColor="#ffffff" stopOpacity={0.78} />
                                  <stop offset="100%" stopColor="#ffffff" stopOpacity={0.05} />
                                </linearGradient>
                              </React.Fragment>
                            );
                          })}
                        </defs>
                        <CartesianGrid
                          strokeDasharray="3 4"
                          stroke="rgba(148,163,184,0.35)"
                          vertical={false}
                        />
                        <XAxis
                          dataKey="year"
                          tick={{ fill: '#334155', fontSize: 11, fontWeight: 600 }}
                          axisLine={{ stroke: 'rgba(148,163,184,0.45)' }}
                          tickLine={false}
                        />
                        <YAxis
                          allowDecimals={false}
                          tick={{ fill: '#64748b', fontSize: 10 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          cursor={{ fill: 'rgba(255,255,255,0.45)' }}
                          contentStyle={{
                            borderRadius: 12,
                            backgroundColor: 'rgba(255, 255, 255, 0.80)',
                            backdropFilter: 'blur(12px)',
                            WebkitBackdropFilter: 'blur(12px)',
                            border: '1px solid rgba(255, 255, 255, 0.95)',
                            boxShadow: '0 10px 24px -8px rgba(15, 23, 42, 0.18)',
                            fontSize: 11,
                            fontWeight: 600,
                          }}
                        />
                        {box.series.map((s) => {
                          const gradId = `glass_${box.id}_${s.key}`;
                          return (
                            <Bar
                              key={s.key}
                              dataKey={s.key}
                              name={isEn ? s.labelEn : s.label}
                              fill={s.color}
                              maxBarSize={36}
                              shape={(props: unknown) => {
                                const p = props as {
                                  x?: number;
                                  y?: number;
                                  width?: number;
                                  height?: number;
                                };
                                return (
                                  <GlassBarShape
                                    x={p.x}
                                    y={p.y}
                                    width={p.width}
                                    height={p.height}
                                    fill={s.color}
                                    gradId={gradId}
                                  />
                                );
                              }}
                            />
                          );
                        })}
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};

