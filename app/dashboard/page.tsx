'use client';

import React, { useState, useEffect, useLayoutEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import type { DashboardWidgets, TaskItem, EmailItem, CalendarEventItem } from '@/app/api/dashboard/route';
import {
  getHoursInToronto,
  formatTimeToronto,
  formatInToronto,
  getCurrentDateTorontoISO,
} from '@/lib/format-date';
import {
  Mail,
  CalendarDays,
  ListTodo,
  Sparkles,
  MessageCircle,
  Brain,
  FileText,
  RefreshCw,
  Newspaper,
  Bot,
  Server,
  Globe,
  Zap,
  ChevronRight,
  Send,
  Check,
  Search,
  PenLine,
  Bell,
  Clock,
  Bookmark,
  Upload,
  ScanLine,
} from 'lucide-react';

const REFRESH_MS = 15_000;

/* ── Design-system palette (warmer, richer than before) ───────────────── */
const C = {
  blue:     '#4A90D9',
  darkBlue: '#2B6CB0',
  green:    '#38A169',
  orange:   '#E8863A',
  purple:   '#9F7AEA',
  slate:    '#5A6A7E',
  amber:    '#D69E2E',
  teal:     '#2C9F90',
  rose:     '#E5637A',
  navy:     '#1A365D',
} as const;

/* ── Gradients per module (header strips) ─────────────────────────────── */
const GRAD = {
  email:    'linear-gradient(135deg, #4A90D9 0%, #2B6CB0 100%)',
  calendar: 'linear-gradient(135deg, #38A169 0%, #2F855A 100%)',
  chat:     'linear-gradient(135deg, #5A6A7E 0%, #4A5568 100%)',
  research: 'linear-gradient(135deg, #2B6CB0 0%, #1A365D 100%)',
  news:     'linear-gradient(135deg, #E8863A 0%, #C05621 100%)',
  memory:   'linear-gradient(135deg, #9F7AEA 0%, #6B46C1 100%)',
  tasks:    'linear-gradient(135deg, #E8863A 0%, #DD6B20 100%)',
  docs:     'linear-gradient(135deg, #D69E2E 0%, #B7791F 100%)',
} as const;

// ── Helpers ─────────────────────────────────────────────────────────────
function getGreeting() {
  const h = getHoursInToronto();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}
function getTorontoDateDisplay() {
  const iso = getCurrentDateTorontoISO();
  const [y, m, d] = iso.split('-').map(Number);
  return formatInToronto(new Date(y!, m! - 1, d!), { month: 'short', day: 'numeric', year: 'numeric' });
}

// ── Compact action button (pill) ────────────────────────────────────────
function Btn({ href, label, color, icon: Icon }: { href: string; label: string; color: string; icon?: React.ElementType }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold transition-all hover:brightness-110 hover:shadow-sm whitespace-nowrap"
      style={{ backgroundColor: color, color: '#fff' }}
    >
      {Icon && <Icon className="w-3 h-3" />}
      {label}
    </Link>
  );
}

// ── Feature bullet (with arrow) ─────────────────────────────────────────
function Feature({ text }: { text: string }) {
  return (
    <li className="flex items-center gap-1.5 text-[10.5px] text-gray-600 leading-snug">
      <ChevronRight className="w-3 h-3 text-gray-400 flex-shrink-0" />
      {text}
    </li>
  );
}

// ── Module card ─────────────────────────────────────────────────────────
interface CardProps {
  title: string;
  agent: string;
  gradient: string;
  color: string;
  icon: React.ElementType;
  features: string[];
  children?: React.ReactNode;
  actions?: React.ReactNode;
  style?: React.CSSProperties;
}

function ModuleCard({ title, agent, gradient, icon: Icon, features, children, actions, style }: CardProps) {
  return (
    <div
      className="absolute rounded-2xl overflow-hidden"
      style={{
        width: 220,
        background: '#fff',
        border: '1px solid rgba(0,0,0,0.08)',
        boxShadow: '0 4px 24px -4px rgba(0,0,0,0.10), 0 1px 3px rgba(0,0,0,0.06)',
        ...style,
      }}
    >
      {/* Colored header bar */}
      <div className="flex items-center gap-2.5 px-3.5 py-2.5" style={{ background: gradient }}>
        <div className="w-8 h-8 rounded-xl bg-white/25 flex items-center justify-center flex-shrink-0 backdrop-blur-sm">
          <Icon className="w-[18px] h-[18px] text-white drop-shadow" />
        </div>
        <div className="min-w-0">
          <div className="text-white font-bold text-[13px] leading-tight truncate drop-shadow-sm">{title}</div>
          <div className="text-white/70 text-[9px] leading-tight font-medium">{agent}</div>
        </div>
      </div>

      {/* White body */}
      <div className="px-3.5 pt-2.5 pb-3">
        {children}
        <ul className="space-y-0.5 mb-2">
          {features.map((f, i) => <Feature key={i} text={f} />)}
        </ul>
        {actions && <div className="flex flex-wrap gap-1.5">{actions}</div>}
      </div>
    </div>
  );
}

// ── MIA Avatar (AI-generated SVG bust) ──────────────────────────────────
function MIAAvatar({ size = 120 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg">
      {/* Background circle */}
      <circle cx="60" cy="60" r="60" fill="url(#mia_bg)" />
      {/* Hair back */}
      <ellipse cx="60" cy="52" rx="32" ry="34" fill="#3E2723" />
      {/* Neck */}
      <rect x="52" y="78" width="16" height="12" rx="4" fill="#E8B89D" />
      {/* Face */}
      <ellipse cx="60" cy="56" rx="24" ry="26" fill="#F0C8A8" />
      {/* Hair front bangs */}
      <path d="M36 48c0-16 10-28 24-28s24 12 24 28c0 0-6-14-24-14S36 48 36 48z" fill="#3E2723" />
      {/* Hair sides */}
      <path d="M36 48c-2 8-3 18-1 28 1 4 3 2 3-1 0-8 1-16 2-20" fill="#4E342E" opacity="0.7" />
      <path d="M84 48c2 8 3 18 1 28-1 4-3 2-3-1 0-8-1-16-2-20" fill="#4E342E" opacity="0.7" />
      {/* Eyes */}
      <ellipse cx="50" cy="54" rx="3.5" ry="4" fill="#2D3748" />
      <ellipse cx="70" cy="54" rx="3.5" ry="4" fill="#2D3748" />
      <circle cx="51.2" cy="53" r="1.2" fill="#fff" />
      <circle cx="71.2" cy="53" r="1.2" fill="#fff" />
      {/* Eyebrows */}
      <path d="M44 48c2-2 5-3 8-2" stroke="#5D4037" strokeWidth="1.5" strokeLinecap="round" fill="none" />
      <path d="M68 46c3-1 6 0 8 2" stroke="#5D4037" strokeWidth="1.5" strokeLinecap="round" fill="none" />
      {/* Nose */}
      <path d="M58 60c1 2 3 2 4 0" stroke="#D4A088" strokeWidth="1" strokeLinecap="round" fill="none" />
      {/* Smile */}
      <path d="M50 66c4 5 16 5 20 0" stroke="#C0755A" strokeWidth="1.5" strokeLinecap="round" fill="none" />
      {/* Lips color */}
      <path d="M52 66c3 3 13 3 16 0" stroke="#E57373" strokeWidth="1.2" strokeLinecap="round" fill="none" opacity="0.6" />
      {/* Headset band */}
      <path d="M32 50c0-18 12-32 28-32s28 14 28 32" stroke="#37474F" strokeWidth="3.5" strokeLinecap="round" fill="none" />
      {/* Headset ear pieces */}
      <rect x="28" y="46" width="10" height="16" rx="5" fill="#37474F" />
      <rect x="82" y="46" width="10" height="16" rx="5" fill="#37474F" />
      {/* Ear cushions */}
      <rect x="29" y="48" width="8" height="12" rx="4" fill="#546E7A" />
      <rect x="83" y="48" width="8" height="12" rx="4" fill="#546E7A" />
      {/* Mic arm */}
      <path d="M29 58c-4 2-6 8-4 14" stroke="#455A64" strokeWidth="2" strokeLinecap="round" fill="none" />
      {/* Mic head */}
      <circle cx="25" cy="73" r="3.5" fill="#37474F" />
      <circle cx="25" cy="73" r="2" fill="#455A64" />
      {/* Shirt / collar visible */}
      <path d="M42 88c4-4 12-6 18-6s14 2 18 6c4 4 6 12 6 20H36c0-8 2-16 6-20z" fill="#4A90D9" />
      <path d="M52 88l8 8 8-8" stroke="#fff" strokeWidth="1.5" fill="none" opacity="0.6" />
      <defs>
        <radialGradient id="mia_bg" cx="0.4" cy="0.3" r="0.7">
          <stop offset="0%" stopColor="#63B3ED" />
          <stop offset="50%" stopColor="#3182CE" />
          <stop offset="100%" stopColor="#1A365D" />
        </radialGradient>
      </defs>
    </svg>
  );
}

// ── Central MIA badge ────────────────────────────────────────────────────
const MIABadge = React.forwardRef<HTMLAnchorElement>(function MIABadge(_, ref) {
  return (
    <Link
      ref={ref}
      href="/chat"
      className="absolute flex flex-col items-center justify-center rounded-full hover:scale-[1.03] transition-transform duration-300 overflow-hidden group mia-breathe"
      style={{
        left: 463,
        top: 209,
        width: 224,
        height: 224,
        background: 'radial-gradient(ellipse at 40% 30%, #63B3ED 0%, #2B6CB0 40%, #1A365D 75%, #0B1929 100%)',
        boxShadow: '0 0 60px -10px rgba(66,153,225,0.55), 0 0 120px -30px rgba(99,179,237,0.25), 0 8px 32px rgba(0,0,0,0.15)',
        border: '3px solid rgba(99,179,237,0.35)',
      }}
    >
      {/* Subtle grid pattern */}
      <div className="absolute inset-0 rounded-full opacity-15" style={{
        backgroundImage: 'repeating-linear-gradient(0deg,rgba(255,255,255,0.12) 0px,rgba(255,255,255,0.12) 1px,transparent 1px,transparent 16px),' +
          'repeating-linear-gradient(90deg,rgba(255,255,255,0.12) 0px,rgba(255,255,255,0.12) 1px,transparent 1px,transparent 16px)',
      }} />
      {/* Inner rings */}
      <div className="absolute inset-3 rounded-full border border-blue-300/15" />
      <div className="absolute inset-6 rounded-full border border-blue-200/10" />

      {/* Avatar */}
      <div className="relative z-10 flex flex-col items-center -mt-1">
        <div className="w-[88px] h-[88px] rounded-full overflow-hidden mb-1 shadow-lg ring-2 ring-white/20">
          <MIAAvatar size={88} />
        </div>
        <span className="text-white font-black text-[22px] tracking-[0.2em] drop-shadow-md leading-none">
          MIA
        </span>
        <span className="text-blue-200/80 text-[8px] text-center leading-snug mt-0.5 px-3 font-medium">
          The Ultimate AI<br />Personal Assistant
        </span>
      </div>

      {/* Hover hint */}
      <div className="absolute bottom-3 text-[8px] text-blue-200/40 group-hover:text-blue-200/80 transition-colors font-medium">
        Click to Chat →
      </div>
    </Link>
  );
});

// ── SVG Connector arrows ─────────────────────────────────────────────────
const CANVAS_W = 1150;
const CANVAS_H = 770;

const DEFAULT_CAL_PATH = 'M448,215 L493,252';
const DEFAULT_REX_PATH = 'M8,347 L468,326';
const REX_CARD_LEFT = 8;
const REX_CARD_TOP = 370;

// ── Bounding-box geometry helpers (unchanged logic) ──────────────────────
interface CanvasRect { left: number; top: number; width: number; height: number; }

function getCanvasRect(elementRect: DOMRect, containerRect: DOMRect, scale: number): CanvasRect {
  return { left: (elementRect.left - containerRect.left) / scale, top: (elementRect.top - containerRect.top) / scale, width: elementRect.width / scale, height: elementRect.height / scale };
}

function nearEdgeIntersection(origin: {x:number;y:number}, u: {x:number;y:number}, rect: CanvasRect): {x:number;y:number}|null {
  const r=rect.left+rect.width, b=rect.top+rect.height, cx=rect.left+rect.width/2, cy=rect.top+rect.height/2;
  if(cx<origin.x&&u.x!==0){const t=(r-origin.x)/u.x;if(t<=0)return null;return{x:r,y:Math.max(rect.top,Math.min(origin.y+t*u.y,b))};}
  if(cx>origin.x&&u.x!==0){const t=(rect.left-origin.x)/u.x;if(t<=0)return null;return{x:rect.left,y:Math.max(rect.top,Math.min(origin.y+t*u.y,b))};}
  if(cy<origin.y&&u.y!==0){const t=(b-origin.y)/u.y;if(t<=0)return null;return{x:Math.max(rect.left,Math.min(origin.x+t*u.x,r)),y:b};}
  if(cy>origin.y&&u.y!==0){const t=(rect.top-origin.y)/u.y;if(t<=0)return null;return{x:Math.max(rect.left,Math.min(origin.x+t*u.x,r)),y:rect.top};}
  return null;
}

function closestPointOnRectPerimeter(rect: CanvasRect, cx: number, cy: number): {x:number;y:number} {
  const r=rect.left+rect.width,b=rect.top+rect.height;
  const px=Math.max(rect.left,Math.min(cx,r)),py=Math.max(rect.top,Math.min(cy,b));
  if(px>rect.left&&px<r&&py>rect.top&&py<b){const dL=px-rect.left,dR=r-px,dT=py-rect.top,dB=b-py,m=Math.min(dL,dR,dT,dB);if(m===dL)return{x:rect.left,y:py};if(m===dR)return{x:r,y:py};if(m===dT)return{x:px,y:rect.top};return{x:px,y:b};}
  return{x:px,y:py};
}

function computePerimeterToPerimeterPath(miaRect: CanvasRect, cardRect: CanvasRect): string {
  const mx=miaRect.left+miaRect.width/2,my=miaRect.top+miaRect.height/2,mr=Math.min(miaRect.width,miaRect.height)/2;
  const cx=cardRect.left+cardRect.width/2,cy=cardRect.top+cardRect.height/2;
  const dx=cx-mx,dy=cy-my,d=Math.hypot(dx,dy)||1,ux=dx/d,uy=dy/d;
  const sx=mx+ux*mr,sy=my+uy*mr;
  const end=nearEdgeIntersection({x:mx,y:my},{x:ux,y:uy},cardRect);
  if(!end){const fb=closestPointOnRectPerimeter(cardRect,mx,my);return`M${Math.round(sx)},${Math.round(sy)} L${Math.round(fb.x)},${Math.round(fb.y)}`;}
  return`M${Math.round(sx)},${Math.round(sy)} L${Math.round(end.x)},${Math.round(end.y)}`;
}

function computeCardToMiaPath(cardRect: CanvasRect, miaRect: CanvasRect): string {
  const cx=cardRect.left+cardRect.width/2,cy=cardRect.top+cardRect.height/2;
  const mx=miaRect.left+miaRect.width/2,my=miaRect.top+miaRect.height/2,mr=Math.min(miaRect.width,miaRect.height)/2;
  const dx=mx-cx,dy=my-cy,d=Math.hypot(dx,dy)||1,vx=dx/d,vy=dy/d;
  const r=cardRect.left+cardRect.width,b=cardRect.top+cardRect.height;
  let tE=Infinity;
  if(vx!==0){const t1=(r-cx)/vx;if(t1>0){const y=cy+t1*vy;if(y>=cardRect.top&&y<=b)tE=Math.min(tE,t1);}const t2=(cardRect.left-cx)/vx;if(t2>0){const y=cy+t2*vy;if(y>=cardRect.top&&y<=b)tE=Math.min(tE,t2);}}
  if(vy!==0){const t1=(b-cy)/vy;if(t1>0){const x=cx+t1*vx;if(x>=cardRect.left&&x<=r)tE=Math.min(tE,t1);}const t2=(cardRect.top-cy)/vy;if(t2>0){const x=cx+t2*vx;if(x>=cardRect.left&&x<=r)tE=Math.min(tE,t2);}}
  const sx=cx+tE*vx,sy=cy+tE*vy;
  const ax=cx-mx,ay=cy-my,av=ax*vx+ay*vy,disc=av*av-(ax*ax+ay*ay-mr*mr);
  let ex:number,ey:number;
  if(disc<0){ex=mx-vx*mr;ey=my-vy*mr;}else{const sq=Math.sqrt(disc),t1=-av-sq,t2=-av+sq,tc=t1>0?t1:t2>0?t2:t1;ex=cx+tc*vx;ey=cy+tc*vy;}
  return`M${Math.round(sx)},${Math.round(sy)} L${Math.round(ex)},${Math.round(ey)}`;
}

// ── Arrow defs & paths ──────────────────────────────────────────────────
const ARROWS = [
  { d: 'M575,181 Q575,197 575,214', color: '#6366f1', len: 33, delay: 0.35, w: 4.5 },
  { d: 'M575,428 L575,447', color: '#4A90D9', len: 19, delay: 0.9, w: 2.4 },
  { d: 'M380,505 Q380,518 380,530', color: C.blue, len: 25, delay: 1.1, w: 2 },
  { d: 'M575,505 Q575,518 575,530', color: C.orange, len: 25, delay: 1.2, w: 2 },
] as const;

const BOT_ROW_Y = 568;
const DOTTED_LINE_COLOR = '#94a3b8';
const REQUEST_SENT_START = 281;
const TASK_BOT_RIGHT = 808;
const AUTO_ACTIONS_END = TASK_BOT_RIGHT + 38;
const LABEL_LINE_HEIGHT = 14;

const DOTTED_FLOWS = [
  { d: `M${REQUEST_SENT_START},${BOT_ROW_Y} L342,${BOT_ROW_Y}`, label: 'Request Sent', labelLines: ['Request','Sent'] as const, labelX: REQUEST_SENT_START-56, labelY: 556 },
  { d: `M418,${BOT_ROW_Y} L537,${BOT_ROW_Y}`, label: '' },
  { d: `M613,${BOT_ROW_Y} L732,${BOT_ROW_Y}`, label: '' },
  { d: `M${TASK_BOT_RIGHT},${BOT_ROW_Y} L${AUTO_ACTIONS_END},${BOT_ROW_Y}`, label: 'Automated Actions', labelLines: ['Automated','Actions'] as const, labelX: AUTO_ACTIONS_END+38, labelY: 556, textAnchor: 'middle' as const },
] as const;

// ── Connector SVG component ─────────────────────────────────────────────
function ConnectorArrows({ calPathD = DEFAULT_CAL_PATH, rexPathD = DEFAULT_REX_PATH }: { calPathD?: string; rexPathD?: string }) {
  // Helper to render a glowing bidirectional line
  const biLine = (d: string, color: string, id: string) => (
    <g key={id}>
      <path d={d} fill="none" stroke={color} strokeWidth={8} strokeLinecap="round" opacity={0.08} />
      <path d={d} fill="none" stroke={color} strokeWidth={4} strokeLinecap="round" opacity={0.18} />
      <path d={d} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" opacity={0.85}
        markerEnd={`url(#${id}F)`} markerStart={`url(#${id}R)`} />
    </g>
  );

  return (
    <svg className="absolute inset-0 pointer-events-none" style={{ zIndex: 20 }} width={CANVAS_W} height={CANVAS_H} viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}>
      <defs>
        {/* Arrow tips for each line */}
        {['aria','cal','rex','nova','memo','sage'].map(id => [
          <marker key={`${id}F`} id={`${id}F`} markerWidth="7" markerHeight="7" refX="5.5" refY="3.5" orient="auto"><path d="M0,0.5 L6,3.5 L0,6.5 Z" fill="currentColor" opacity="0.85" /></marker>,
          <marker key={`${id}R`} id={`${id}R`} markerWidth="7" markerHeight="7" refX="0.5" refY="3.5" orient="auto-start-reverse"><path d="M0,0.5 L6,3.5 L0,6.5 Z" fill="currentColor" opacity="0.85" /></marker>,
        ]).flat()}
        {ARROWS.map((a, i) => (
          <marker key={i} id={`tip-${i}`} markerWidth="7" markerHeight="7" refX="5.5" refY="3.5" orient="auto"><path d="M0,0.5 L6,3.5 L0,6.5 Z" fill={a.color} opacity="0.9" /></marker>
        ))}
        <marker id="ftip-dotted" markerWidth="7" markerHeight="7" refX="5.5" refY="3.5" orient="auto"><path d="M0,0.5 L6,3.5 L0,6.5 Z" fill={DOTTED_LINE_COLOR} opacity="0.9" /></marker>
      </defs>
      <style>{`
        @keyframes flowData { from{stroke-dashoffset:0}to{stroke-dashoffset:24} }
        .conn-flow { stroke-dasharray:10 14; animation:flowData 2s linear infinite; }
        .bi-marker-aria { color: #4A90D9 }
        .bi-marker-cal { color: ${C.green} }
        .bi-marker-rex { color: ${C.orange} }
        .bi-marker-nova { color: ${C.darkBlue} }
        .bi-marker-memo { color: ${C.purple} }
        .bi-marker-sage { color: ${C.teal} }
      `}</style>

      {/* Bidirectional lines: module ↔ MIA */}
      {biLine('M218,215 L472,291', '#4A90D9', 'aria')}
      {biLine(calPathD, C.green, 'cal')}
      {biLine(rexPathD, C.orange, 'rex')}
      {biLine('M704,215 Q678,230 658,253', C.darkBlue, 'nova')}
      {biLine('M932,289 Q806,300 681,316', C.purple, 'memo')}
      {biLine('M932,471 Q803,420 674,363', C.teal, 'sage')}

      {/* Animated flow arrows */}
      {ARROWS.map((a, i) => (
        <g key={`flow-${i}`}>
          <path d={a.d} fill="none" stroke={a.color} strokeWidth={a.w+3} strokeLinecap="round" opacity={0.15} />
          <path d={a.d} fill="none" stroke={a.color} strokeWidth={a.w} strokeDasharray="10 14" strokeLinecap="round"
            markerEnd={`url(#tip-${i})`} opacity={0.85} className="conn-flow" style={{ animationDelay: `${a.delay*0.3}s` }} />
        </g>
      ))}

      {/* Task Bot vertical */}
      <path d="M770,505 L770,530" fill="none" stroke={C.green} strokeWidth={2} strokeLinecap="round" opacity={0.85} />

      {/* Dotted flow lines */}
      {DOTTED_FLOWS.map((a, i) => (
        <g key={`dot-${i}`}>
          <path d={a.d} fill="none" stroke={DOTTED_LINE_COLOR} strokeWidth={2} strokeLinecap="round" strokeDasharray="6 6" opacity={0.7} markerEnd="url(#ftip-dotted)" />
          {'label' in a && a.label && (
            <text x={'labelX' in a ? a.labelX : 0} y={'labelY' in a ? a.labelY : 0} fill="#64748b" fontSize="11" fontWeight="600" fontFamily="system-ui" opacity={0.8}
              textAnchor={'textAnchor' in a ? a.textAnchor : 'start'}>
              {'labelLines' in a && a.labelLines ? (<>
                <tspan x={'labelX' in a ? a.labelX : 0} dy={0}>{a.labelLines[0]}</tspan>
                <tspan x={'labelX' in a ? a.labelX : 0} dy={LABEL_LINE_HEIGHT}>{a.labelLines[1]}</tspan>
              </>) : a.label}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}

// ── AI Manager Hub ───────────────────────────────────────────────────────
function AIManagerHub() {
  return (
    <div className="absolute rounded-2xl overflow-hidden" style={{
      left: 327, top: 447, width: 497, height: 58,
      background: 'linear-gradient(135deg, rgba(26,54,93,0.92) 0%, rgba(45,55,72,0.92) 100%)',
      backdropFilter: 'blur(12px)',
      border: '1px solid rgba(74,144,217,0.3)',
      boxShadow: '0 8px 32px -4px rgba(15,23,42,0.5)',
    }}>
      <div className="flex items-center justify-between h-full px-5">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-blue-400/15 flex items-center justify-center">
            <Server className="w-4 h-4 text-blue-300" />
          </div>
          <div>
            <div className="text-white font-bold text-[13px] leading-tight">AI Manager Agent</div>
            <div className="text-blue-300/50 text-[9px]">Orchestration &amp; Automation Layer</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {[0,1,2].map(i => (
            <div key={i} className="flex flex-col gap-0.5">
              {[0,1].map(j => (
                <div key={j} className="w-7 h-[6px] rounded-sm" style={{
                  background: j===0 ? 'rgba(74,144,217,0.4)' : 'rgba(99,102,241,0.3)',
                  border: '1px solid rgba(74,144,217,0.2)',
                }} />
              ))}
            </div>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          <Zap className="w-3.5 h-3.5 text-emerald-400" />
          <span className="text-gray-400 text-[10px]">Automated Actions</span>
          <span className="text-gray-500 text-[10px]">→</span>
        </div>
      </div>
    </div>
  );
}

// ── Bot icon ─────────────────────────────────────────────────────────────
function BotIcon({ label, sublabel, color, cx, cy, chatQuery }: { label: string; sublabel: string; color: string; cx: number; cy: number; chatQuery: string }) {
  const r = 38;
  return (
    <div className="absolute flex flex-col items-center" style={{ left: cx-r, top: cy-r }}>
      <Link href={`/chat?q=${encodeURIComponent(chatQuery)}`} title={chatQuery}
        className="flex flex-col items-center justify-center rounded-full select-none transition-all duration-150 hover:scale-110 hover:brightness-110 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
        style={{ width: r*2, height: r*2, background: `radial-gradient(circle at 38% 35%,${color}ee,${color}88)`, borderWidth: 2, borderColor: `${color}70`, boxShadow: `0 4px 18px -2px ${color}55` }}>
        <Bot className="w-6 h-6 text-white drop-shadow" />
        <span className="text-[8px] text-white/80 font-semibold mt-0.5 leading-none">{label.split(' ')[0]}</span>
      </Link>
      <div className="mt-1.5 text-center">
        <div className="text-[10.5px] font-bold text-gray-700 leading-tight">{label}</div>
        <div className="text-[9px] text-gray-500">{sublabel}</div>
      </div>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────
export default function DashboardPage() {
  const [data, setData] = useState<DashboardWidgets | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [time, setTime] = useState(() => formatTimeToronto());
  const [dateDisplay, setDateDisplay] = useState(getTorontoDateDisplay);
  const [userName, setUserName] = useState('Rodney');
  const [liveUnreadCount, setLiveUnreadCount] = useState<number | null>(null);
  const canvasWrapRef = useRef<HTMLDivElement>(null);
  const canvasInnerRef = useRef<HTMLDivElement>(null);
  const miaBadgeRef = useRef<HTMLAnchorElement>(null);
  const calCardRef = useRef<HTMLDivElement>(null);
  const rexCardRef = useRef<HTMLDivElement>(null);
  const [canvasScale, setCanvasScale] = useState(1);
  const [calPathD, setCalPathD] = useState(DEFAULT_CAL_PATH);
  const [rexPathD, setRexPathD] = useState(DEFAULT_REX_PATH);

  // Dynamic arrow path calculation (CAL)
  useLayoutEffect(() => {
    const container=canvasInnerRef.current, mia=miaBadgeRef.current, cal=calCardRef.current;
    if(!container||!mia||!cal)return;
    const update=()=>{const cr=container.getBoundingClientRect();setCalPathD(computeCardToMiaPath(getCanvasRect(cal.getBoundingClientRect(),cr,canvasScale),getCanvasRect(mia.getBoundingClientRect(),cr,canvasScale)));};
    update();const ro=new ResizeObserver(update);ro.observe(container);ro.observe(mia);ro.observe(cal);return()=>ro.disconnect();
  }, [canvasScale, data?.calendar]);

  // Dynamic arrow path calculation (REX)
  useLayoutEffect(() => {
    const container=canvasInnerRef.current, mia=miaBadgeRef.current, rex=rexCardRef.current;
    if(!container||!mia||!rex)return;
    const update=()=>{const cr=container.getBoundingClientRect();setRexPathD(computePerimeterToPerimeterPath(getCanvasRect(mia.getBoundingClientRect(),cr,canvasScale),getCanvasRect(rex.getBoundingClientRect(),cr,canvasScale)));};
    update();const ro=new ResizeObserver(update);ro.observe(container);ro.observe(mia);ro.observe(rex);return()=>ro.disconnect();
  }, [canvasScale, data?.tasks]);

  useEffect(() => { fetch('/api/preference?key=name').then(r=>r.ok?r.json():{value:null}).then((j:{value?:string|null})=>{const n=j?.value?.trim();if(n)setUserName(n);}).catch(()=>{}); }, []);

  const fetchDashboard = useCallback(async (showRefreshing = false) => {
    if(showRefreshing)setRefreshing(true);
    try{const res=await fetch('/api/dashboard');setData(res.ok?await res.json():null);}catch{setData(null);}finally{setLoading(false);if(showRefreshing)setRefreshing(false);}
  }, []);

  useEffect(()=>{fetchDashboard();const id=setInterval(fetchDashboard,REFRESH_MS);return()=>clearInterval(id);}, [fetchDashboard]);
  useEffect(()=>{const id=setInterval(()=>{setTime(formatTimeToronto());setDateDisplay(getTorontoDateDisplay());},1000);return()=>clearInterval(id);}, []);
  useEffect(()=>{const update=()=>{if(!canvasWrapRef.current)return;const aW=canvasWrapRef.current.offsetWidth-32,aH=window.innerHeight-90;setCanvasScale(Math.min(1,aW/CANVAS_W,aH/CANVAS_H));};update();window.addEventListener('resize',update);return()=>window.removeEventListener('resize',update);}, []);
  useEffect(()=>{const poll=()=>fetch('/api/stats').then(r=>r.ok?r.json():null).then((j:{emailCount?:number}|null)=>{if(typeof j?.emailCount==='number')setLiveUnreadCount(j.emailCount);}).catch(()=>{});poll();const id=setInterval(poll,60_000);return()=>clearInterval(id);}, []);

  if (loading && !data) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: 'linear-gradient(135deg,#EBF4FF 0%,#D6E4F0 50%,#DDD6FE 100%)' }}>
        <div className="flex items-center gap-3 text-blue-700 animate-pulse"><Sparkles className="w-6 h-6" /><span className="font-semibold text-lg">Loading MIA Dashboard…</span></div>
      </div>
    );
  }

  const email=data?.email, calendar=data?.calendar, tasks=data?.tasks, news=data?.news, aiNews=data?.aiNews, notes=data?.notes, documents=data?.documents;

  return (
    <div className="min-h-screen font-sans antialiased" style={{ background: 'linear-gradient(150deg, #EBF4FF 0%, #DBEAFE 35%, #D6E4F0 60%, #E9E2F8 85%, #EDE9FE 100%)' }}>
      <style>{`
        @keyframes mia-breathe { 0%,100%{transform:scale(1);opacity:1} 50%{transform:scale(1.02);opacity:0.98} }
        .mia-breathe { animation: mia-breathe 3.5s ease-in-out infinite; }
      `}</style>

      {/* ── Sticky header ─────────────────────────────────────────────── */}
      <header className="sticky top-0 z-50 px-6 py-3 flex items-center justify-between" style={{
        background: 'rgba(255,255,255,0.75)', backdropFilter: 'blur(16px)',
        borderBottom: '1px solid rgba(147,197,253,0.4)', boxShadow: '0 1px 12px rgba(59,130,246,0.06)',
      }}>
        <div>
          <h1 className="text-lg font-bold text-gray-800 leading-tight">{getGreeting()}, {userName}</h1>
          <p className="text-xs text-gray-500">{dateDisplay} · {time} <span className="text-gray-400">(Toronto, Canada)</span></p>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/chat" className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-white text-sm font-semibold transition-all hover:opacity-90 shadow-lg"
            style={{ background: 'linear-gradient(135deg,#6366f1,#4A90D9)', boxShadow: '0 4px 14px rgba(99,102,241,0.3)' }}>
            <MessageCircle className="w-4 h-4" />Open Chat
          </Link>
          <button type="button" onClick={()=>fetchDashboard(true)} disabled={refreshing}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors shadow-md">
            <RefreshCw className={`w-4 h-4 ${refreshing?'animate-spin':''}`} />{refreshing?'Refreshing…':'Refresh'}
          </button>
        </div>
      </header>

      {/* ── Canvas ────────────────────────────────────────────────────── */}
      <div className="overflow-hidden py-4 px-4" ref={canvasWrapRef}>
        <div className="mx-auto" style={{ width: CANVAS_W*canvasScale, height: CANVAS_H*canvasScale }}>
          <div ref={canvasInnerRef} className="relative" style={{ width: CANVAS_W, height: CANVAS_H, transform: `scale(${canvasScale})`, transformOrigin: 'top left' }}>

            {/* Pale canvas bg */}
            <div className="absolute rounded-3xl" style={{
              inset: 12, background: 'rgba(255,255,255,0.35)',
              border: '1.5px solid rgba(255,255,255,0.85)',
              boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.6), 0 0 0 1px rgba(147,197,253,0.2)',
            }} />

            <ConnectorArrows calPathD={calPathD} rexPathD={rexPathD} />

            {/* ─── 1. Email Manager ────────────────────── */}
            <ModuleCard title="Email Manager" agent="ARIA" gradient={GRAD.email} color={C.blue} icon={Mail}
              features={['Read & Summarize Emails','Draft Replies','Send & Track Emails']} style={{ left: 8, top: 10 }}
              actions={<>
                <Btn href={`/chat?q=${encodeURIComponent('Draft a reply to my latest email')}`} label="Draft Reply" color={C.blue} icon={PenLine} />
                <Btn href={`/chat?q=${encodeURIComponent('Compose a new email')}`} label="Compose" color={C.blue} icon={Mail} />
                <Btn href={`/chat?q=${encodeURIComponent('Send the draft I prepared')}`} label="Send" color={C.blue} icon={Send} />
              </>}>
              <div className="mb-2">
                {email?.error ? <p className="text-amber-600 text-[10px]">{email.error}</p> : (<>
                  <div className="flex items-baseline gap-1.5 mb-2">
                    <span className="text-2xl font-black text-gray-800">{liveUnreadCount??email?.unreadCount??'—'}</span>
                    <span className="text-[10px] text-gray-500">unread</span>
                    <span className="ml-auto flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /><span className="text-[9px] text-gray-400">live</span></span>
                  </div>
                  <div className="space-y-1">
                    {(email?.recentEmails??[]).slice(0,3).map((e: EmailItem) => (
                      <Link key={e.id} href={`/chat?q=${encodeURIComponent(`Summarize and reply to email from ${e.from} with subject: ${e.subject}`)}`}
                        className="flex items-start gap-1.5 rounded-lg px-2 py-1 transition-colors hover:bg-blue-50/80 border border-transparent hover:border-blue-200/50 group">
                        <span className="mt-[5px] w-1.5 h-1.5 rounded-full flex-shrink-0 bg-blue-400" />
                        <div className="min-w-0">
                          <p className="text-[10px] font-semibold text-gray-800 truncate leading-tight group-hover:text-blue-700">{e.subject}</p>
                          <p className="text-[9px] text-gray-500 truncate leading-none">{e.from.replace(/<.*?>/,'').trim()} · <span className="text-gray-400 line-clamp-1">{e.snippet}</span></p>
                        </div>
                      </Link>
                    ))}
                    {!email?.recentEmails?.length && <p className="text-[10px] text-gray-400 italic">No recent emails</p>}
                  </div>
                </>)}
              </div>
            </ModuleCard>

            {/* ─── 2. Smart Calendar ──────────────────── */}
            <div ref={calCardRef} className="absolute" style={{ left: 238, top: 10 }}>
              <ModuleCard title="Smart Calendar" agent="CAL" gradient={GRAD.calendar} color={C.green} icon={CalendarDays}
                features={['Schedule Meetings','Set Reminders','Update Calendar']} style={{ left: 0, top: 0 }}
                actions={<>
                  <Btn href={`/chat?q=${encodeURIComponent('Schedule a meeting for me')}`} label="Schedule" color={C.green} icon={CalendarDays} />
                  <Btn href={`/chat?q=${encodeURIComponent('Set a reminder for my next meeting')}`} label="Remind" color={C.green} icon={Bell} />
                </>}>
                <div className="mb-2">
                  {calendar?.error ? <p className="text-amber-600 text-[10px]">{calendar.error}</p> : (<>
                    <div className="flex items-center gap-1.5 mb-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse flex-shrink-0" />
                      <span className="text-[9px] text-gray-400">{calendar?.events?.length ? `${calendar.events.length} event${calendar.events.length>1?'s':''} today` : 'live · no meetings today'}</span>
                    </div>
                    <div className="space-y-1">
                      {(calendar?.events??[]).slice(0,3).map((e: CalendarEventItem, i: number) => (
                        <Link key={i} href={`/chat?q=${encodeURIComponent(`Tell me about my meeting: ${e.summary}`)}`}
                          className="flex items-start gap-1.5 rounded-lg px-2 py-1 transition-colors hover:bg-green-50/80 border border-transparent hover:border-green-200/50 group">
                          <span className="mt-[5px] w-1.5 h-1.5 rounded-full flex-shrink-0 bg-green-400" />
                          <div className="min-w-0">
                            <p className="text-[10px] font-semibold text-gray-800 truncate leading-tight group-hover:text-green-700">{e.summary}</p>
                            <p className="text-[9px] text-gray-500 leading-none">{formatInToronto(new Date(e.start),{hour:'numeric',minute:'2-digit'})} – {formatInToronto(new Date(e.end),{hour:'numeric',minute:'2-digit'})}</p>
                          </div>
                        </Link>
                      ))}
                      {!calendar?.events?.length && <p className="text-[10px] text-gray-400 italic">No meetings scheduled</p>}
                    </div>
                  </>)}
                </div>
              </ModuleCard>
            </div>

            {/* ─── 3. Unified Chat ────────────────────── */}
            <ModuleCard title="Unified Chat" agent="MIA Core" gradient={GRAD.chat} color={C.slate} icon={MessageCircle}
              features={['One Chat = Everything','All agents in one place','Drop files to analyze']} style={{ left: 470, top: 10 }}
              actions={<Btn href="/chat" label="Open Chat →" color={C.slate} icon={MessageCircle} />}>
              <div className="mb-2">
                <div className="flex justify-between">
                  {([
                    { I: Mail, c: C.blue, q: 'Check my unread emails' },
                    { I: CalendarDays, c: C.green, q: 'What is on my calendar today?' },
                    { I: ListTodo, c: C.orange, q: 'List my pending tasks' },
                    { I: Globe, c: C.darkBlue, q: 'Search the web for the latest AI news' },
                    { I: Brain, c: C.purple, q: 'What do you remember about me?' },
                    { I: FileText, c: C.amber, q: 'Summarize my documents' },
                  ] as const).map(({ I, c, q }, idx) => (
                    <Link key={idx} href={`/chat?q=${encodeURIComponent(q)}`} title={q}
                      className="w-7 h-7 rounded-lg flex items-center justify-center transition-all hover:scale-110 hover:shadow-md"
                      style={{ background: `${c}18`, border: `1px solid ${c}35` }}>
                      <I className="w-4 h-4" style={{ color: c }} />
                    </Link>
                  ))}
                </div>
              </div>
            </ModuleCard>

            {/* ─── 4. AI Research ─────────────────────── */}
            <ModuleCard title="AI Research" agent="NOVA" gradient={GRAD.research} color={C.darkBlue} icon={Globe}
              features={['Web Searches','Find Data','Generate Reports']} style={{ left: 704, top: 10 }}
              actions={<>
                <Btn href={`/chat?q=${encodeURIComponent('Search the web for the latest AI news')}`} label="Search" color={C.darkBlue} icon={Search} />
                <Btn href={`/chat?q=${encodeURIComponent('Generate a research report')}`} label="Report" color={C.darkBlue} icon={FileText} />
              </>}>
              <div className="mb-2">
                <div className="flex items-center gap-1.5 mb-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse flex-shrink-0" />
                  <span className="text-[9px] text-gray-400">live · AI updates today</span>
                </div>
                <div className="space-y-1">
                  {(aiNews?.headlines??[]).slice(0,3).map((h: {title:string;url:string;source:string}, i: number) => (
                    <a key={i} href={h.url} target="_blank" rel="noopener noreferrer"
                      className="flex items-start gap-1.5 rounded-lg px-2 py-1 transition-colors hover:bg-blue-50/80 border border-transparent hover:border-blue-200/50 group">
                      <span className="mt-[5px] w-1.5 h-1.5 rounded-full flex-shrink-0 bg-blue-700" />
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold text-gray-800 truncate leading-tight group-hover:text-blue-800">{h.title}</p>
                        <p className="text-[9px] text-gray-400 leading-none">{h.source}</p>
                      </div>
                    </a>
                  ))}
                  {!aiNews?.headlines?.length && <p className="text-[10px] text-gray-400 italic">Loading AI news…</p>}
                </div>
              </div>
            </ModuleCard>

            {/* ─── 5. News Updates ────────────────────── */}
            <ModuleCard title="News Updates" agent="NOVA" gradient={GRAD.news} color={C.orange} icon={Newspaper}
              features={['Daily Briefings','Tech & AI News','Custom Alerts']} style={{ left: 932, top: 10 }}
              actions={<>
                <Btn href={`/chat?q=${encodeURIComponent("Give me today's top news briefing")}`} label="Briefing" color={C.orange} icon={Newspaper} />
                <Btn href={`/chat?q=${encodeURIComponent('Show me the latest AI and tech news')}`} label="Tech News" color={C.orange} icon={Globe} />
              </>}>
              <div className="mb-2">
                {(news?.headlines??[]).slice(2,4).map((h: {title:string;url:string}, i: number) => (
                  <a key={i} href={h.url} target="_blank" rel="noopener noreferrer" className="block text-[10px] text-orange-800 hover:underline truncate leading-snug">{h.title}</a>
                ))}
                {(!news?.headlines||news.headlines.length<3) && <p className="text-[10px] text-gray-500">Daily news &amp; alerts</p>}
              </div>
            </ModuleCard>

            {/* ─── 6. Knowledge Memory ────────────────── */}
            <ModuleCard title="Knowledge Memory" agent="MEMO" gradient={GRAD.memory} color={C.purple} icon={Brain}
              features={['Store Notes','Save Contacts','Recall Info']} style={{ left: 932, top: 210 }}
              actions={<>
                <Btn href={`/chat?q=${encodeURIComponent('Remember this for me')}`} label="Store" color={C.purple} icon={Bookmark} />
                <Btn href={`/chat?q=${encodeURIComponent('What do you remember about me?')}`} label="Recall" color={C.purple} icon={Brain} />
              </>}>
              <div className="mb-2">
                {notes?.error ? <p className="text-amber-600 text-[10px]">{notes.error}</p> : (<>
                  {(notes?.notes??[]).filter((n: {id:string;title:string;contentPreview:string}, i: number, arr: {id:string;title:string;contentPreview:string}[]) => arr.findIndex(x=>x.title===n.title)===i).slice(0,2).map((n: {id:string;title:string;contentPreview:string}) => (
                    <div key={n.id} className="mb-0.5">
                      <p className="text-[10.5px] font-semibold text-gray-800 truncate leading-tight">{n.title}</p>
                      <p className="text-[9.5px] text-gray-500 truncate">{n.contentPreview}</p>
                    </div>
                  ))}
                  {!notes?.notes?.length && <p className="text-[10px] text-gray-500">Store notes &amp; contacts</p>}
                </>)}
              </div>
            </ModuleCard>

            {/* ─── 7. Task & To-Do ────────────────────── */}
            <div ref={rexCardRef} className="absolute" style={{ left: REX_CARD_LEFT, top: REX_CARD_TOP }}>
              <ModuleCard title="Task & To-Do" agent="REX" gradient={GRAD.tasks} color={C.orange} icon={ListTodo}
                features={['Create Tasks','Track Deadlines','Send Reminders']} style={{ left: 0, top: 0 }}
                actions={<>
                  <Btn href={`/chat?q=${encodeURIComponent('Create a new task')}`} label="Create" color={C.orange} icon={ListTodo} />
                  <Btn href={`/chat?q=${encodeURIComponent('List my pending tasks')}`} label="List" color={C.orange} icon={Check} />
                  <Btn href={`/chat?q=${encodeURIComponent('Prioritize my tasks')}`} label="Prioritize" color={C.orange} icon={Clock} />
                </>}>
                <div className="mb-2">
                  {tasks?.error ? <p className="text-amber-600 text-[10px]">{tasks.error}</p> : (<>
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse flex-shrink-0" />
                      <span className="text-2xl font-black text-gray-800 leading-none">{tasks?.pending??0}</span>
                      <span className="text-[10px] text-gray-500">pending</span>
                      <span className="text-[10px] text-gray-400 ml-auto">{tasks?.completionPercent??0}% done</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-gray-200/80 overflow-hidden mb-1.5">
                      <div className="h-full rounded-full transition-all duration-700" style={{ width: `${tasks?.completionPercent??0}%`, background: 'linear-gradient(90deg,#E8863A,#38A169)' }} />
                    </div>
                    <div className="space-y-1">
                      {(tasks?.todayTasks??[]).slice().sort((a: TaskItem,b: TaskItem)=>{const p: Record<string,number>={high:0,medium:1,low:2};return(p[a.priority]??1)-(p[b.priority]??1);}).slice(0,3).map((t: TaskItem) => (
                        <Link key={t.id} href={`/chat?q=${encodeURIComponent(`Help me work on this task: ${t.title}`)}`}
                          className="flex items-start gap-1.5 rounded-lg px-2 py-1 transition-colors hover:bg-orange-50/80 border border-transparent hover:border-orange-200/50 group">
                          <span className="mt-[5px] w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: t.priority==='high'?'#ef4444':t.priority==='low'?'#22c55e':'#f97316' }} />
                          <div className="min-w-0">
                            <p className="text-[10px] font-semibold text-gray-800 truncate leading-tight group-hover:text-orange-700">{t.title}</p>
                            <p className="text-[9px] text-gray-400 leading-none capitalize">{t.priority} priority{t.dueDate?` · due ${formatInToronto(new Date(t.dueDate),{month:'short',day:'numeric'})}`:''}</p>
                          </div>
                        </Link>
                      ))}
                      {!tasks?.todayTasks?.length && <p className="text-[10px] text-gray-400 italic">No tasks due today</p>}
                    </div>
                  </>)}
                </div>
              </ModuleCard>
            </div>

            {/* ─── 8. Document Processing ─────────────── */}
            <ModuleCard title="Document Processing" agent="SAGE" gradient={GRAD.docs} color={C.amber} icon={FileText}
              features={['Extract Info','Summarize Files','Organize Docs']} style={{ left: 932, top: 388 }}
              actions={<>
                <Btn href="/chat" label="Upload" color={C.amber} icon={Upload} />
                <Btn href={`/chat?q=${encodeURIComponent('Summarize my documents')}`} label="Summarize" color={C.amber} icon={FileText} />
                <Btn href="/chat" label="Scan" color={C.amber} icon={ScanLine} />
              </>}>
              <div className="mb-2">
                {documents?.error ? <p className="text-amber-600 text-[10px]">{documents.error}</p> : (<>
                  {(documents?.documents??[]).slice(0,2).map((d: {id:string;filename:string;summary:string|null;category:string|null}) => (
                    <p key={d.id} className="text-[10px] text-gray-700 truncate leading-snug">{d.filename}</p>
                  ))}
                  {!documents?.documents?.length && <p className="text-[10px] text-gray-500">No documents uploaded yet</p>}
                </>)}
              </div>
            </ModuleCard>

            {/* ─── Central MIA Badge ──────────────────── */}
            <MIABadge ref={miaBadgeRef} />

            {/* ─── AI Manager Hub ─────────────────────── */}
            <AIManagerHub />

            {/* ─── Bot icons ──────────────────────────── */}
            <BotIcon label="Email Bot" sublabel="ARIA Automation" color={C.blue} cx={380} cy={568}
              chatQuery="Check my unread emails and summarize the most important ones" />
            <BotIcon label="Calendar Bot" sublabel="CAL Automation" color={C.orange} cx={575} cy={568}
              chatQuery="What is on my calendar today and what are my upcoming meetings?" />
            <BotIcon label="Task Bot" sublabel="REX Automation" color={C.green} cx={770} cy={568}
              chatQuery="List my pending tasks and help me prioritize what to do next" />

            {/* Footer */}
            <div className="absolute bottom-4 inset-x-0 text-center text-[9.5px] text-gray-400">
              MIA — The Ultimate AI Personal Assistant · Dashboard auto-refreshes every 15s
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}