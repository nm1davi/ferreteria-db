import { useId } from "react";

// Hexágono "plano arriba" (igual que el logo DH) centrado en 100,100
const hexagono = (cx, cy, r) =>
    Array.from({ length: 6 }, (_, i) => {
        const angulo = (Math.PI / 3) * i;
        return `${(cx + r * Math.cos(angulo)).toFixed(2)},${(cy + r * Math.sin(angulo)).toFixed(2)}`;
    }).join(" ");

const circuloComoPath = (cx, cy, r) =>
    `M ${cx - r} ${cy} a ${r} ${r} 0 1 0 ${r * 2} 0 a ${r} ${r} 0 1 0 ${-r * 2} 0 Z`;

const hexagonoComoPath = (cx, cy, r) => `M ${hexagono(cx, cy, r).split(" ").join(" L ")} Z`;

/**
 * Tuerca hexagonal de vidrio: el elemento gráfico de la marca.
 * Puramente decorativa (aria-hidden).
 */
const TuercaVidrio = ({ className }) => {
    const id = useId().replace(/:/g, "");

    return (
        <svg className={className} viewBox="0 0 220 220" aria-hidden="true" focusable="false">
            <defs>
                <linearGradient id={`cara-${id}`} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#8fd2ff" stopOpacity="0.42" />
                    <stop offset="45%" stopColor="#2b7fd6" stopOpacity="0.14" />
                    <stop offset="100%" stopColor="#1a2f7a" stopOpacity="0.1" />
                </linearGradient>
                <linearGradient id={`canto-${id}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#1e9be0" stopOpacity="0.3" />
                    <stop offset="100%" stopColor="#0a1a44" stopOpacity="0.15" />
                </linearGradient>
                <linearGradient id={`brillo-${id}`} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
                    <stop offset="40%" stopColor="#bfe6ff" stopOpacity="0.35" />
                    <stop offset="100%" stopColor="#ffffff" stopOpacity="0.05" />
                </linearGradient>
                <radialGradient id={`halo-${id}`} cx="0.5" cy="0.5" r="0.5">
                    <stop offset="0%" stopColor="#1e9be0" stopOpacity="0.4" />
                    <stop offset="100%" stopColor="#1e9be0" stopOpacity="0" />
                </radialGradient>
            </defs>

            {/* Halo de luz detrás */}
            <circle cx="110" cy="114" r="104" fill={`url(#halo-${id})`} />

            {/* Canto (profundidad) */}
            <path
                d={`${hexagonoComoPath(116, 122, 86)} ${circuloComoPath(116, 122, 36)}`}
                fill={`url(#canto-${id})`}
                fillRule="evenodd"
            />

            {/* Cara frontal con el agujero */}
            <path
                d={`${hexagonoComoPath(106, 106, 86)} ${circuloComoPath(106, 106, 36)}`}
                fill={`url(#cara-${id})`}
                fillRule="evenodd"
                stroke={`url(#brillo-${id})`}
                strokeWidth="1.5"
            />

            {/* Anillo interior (rosca) */}
            <circle cx="106" cy="106" r="36" fill="none" stroke={`url(#brillo-${id})`} strokeWidth="1.2" />
            <circle cx="106" cy="106" r="46" fill="none" stroke="#bfe6ff" strokeOpacity="0.14" strokeWidth="1" />

            {/* Reflejo */}
            <path d="M 63 32 L 149 32 L 128 52 L 74 52 Z" fill="#ffffff" opacity="0.08" />
        </svg>
    );
};

export default TuercaVidrio;
