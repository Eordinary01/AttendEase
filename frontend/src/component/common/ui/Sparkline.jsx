import React from 'react';
import { ResponsiveContainer, AreaChart, Area } from 'recharts';

const colorMap = {
  primary: 'rgb(var(--color-primary))',
  secondary: 'rgb(var(--color-secondary))',
  green: 'rgb(var(--color-status-success-text))',
  red: 'rgb(var(--color-status-error-text))',
  amber: 'rgb(var(--color-status-warning-text))',
};

export const Sparkline = ({
  data = [],
  color = 'primary',
  height = 36,
  className = '',
}) => {
  if (!data || data.length === 0) return null;

  const chartData = data.map((val, idx) => ({
    i: idx,
    value: typeof val === 'object' ? val.value : val,
  }));

  const strokeColor = colorMap[color] || color;

  return (
    <div style={{ height: `${height}px` }} className={`w-full overflow-hidden ${className}`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 2, right: 2, left: 2, bottom: 2 }}>
          <defs>
            <linearGradient id={`spark-${color}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity={0.25} />
              <stop offset="100%" stopColor={strokeColor} stopOpacity={0.0} />
            </linearGradient>
          </defs>
          <Area
            type="monotone"
            dataKey="value"
            stroke={strokeColor}
            strokeWidth={1.75}
            fill={`url(#spark-${color})`}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};

export default Sparkline;
