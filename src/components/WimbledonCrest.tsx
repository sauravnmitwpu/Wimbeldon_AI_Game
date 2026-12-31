import React from 'react';

export const WimbledonCrest: React.FC<{ compact?: boolean; theme?: 'light' | 'dark' }> = ({
  compact = false,
  theme = 'dark',
}) => {
  const isDark = theme === 'dark';
  const wordmarkFill = isDark ? '#f8f8f3' : '#0b2e1b';
  const subFill = isDark ? '#e7dec0' : '#3b1a5a';

  return (
    <div className={`flex flex-col items-start ${compact ? 'gap-1' : 'gap-2.5'}`}>
      <svg
        width={compact ? 180 : 320}
        height={compact ? 56 : 96}
        viewBox="0 0 320 96"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="Wimbledon Championship Tennis"
      >
        {/* Crest Emblem Circle */}
        <circle cx="44" cy="48" r="38" fill="#0b3b24" stroke="#c9a227" strokeWidth="2.5" />
        <circle cx="44" cy="48" r="32" fill="none" stroke="#3b1a5a" strokeWidth="4" />
        <circle cx="44" cy="48" r="29" fill="none" stroke="#f8f8f3" strokeWidth="0.8" strokeOpacity="0.6" />

        {/* Crossed Tennis Rackets */}
        <g transform="translate(44 48)">
          <g transform="rotate(-38)">
            <ellipse cx="0" cy="-12" rx="8.5" ry="11.5" stroke="#f8f8f3" strokeWidth="2" />
            <line x1="-5" y1="-16" x2="5" y2="-16" stroke="#c9a227" strokeWidth="0.8" opacity="0.8" />
            <line x1="-7" y1="-12" x2="7" y2="-12" stroke="#c9a227" strokeWidth="0.8" opacity="0.8" />
            <line x1="-5" y1="-8" x2="5" y2="-8" stroke="#c9a227" strokeWidth="0.8" opacity="0.8" />
            <line x1="0" y1="-23" x2="0" y2="-1" stroke="#c9a227" strokeWidth="0.8" opacity="0.8" />
            <line x1="0" y1="-1" x2="0" y2="20" stroke="#f8f8f3" strokeWidth="2.6" strokeLinecap="round" />
          </g>
          <g transform="rotate(38)">
            <ellipse cx="0" cy="-12" rx="8.5" ry="11.5" stroke="#f8f8f3" strokeWidth="2" />
            <line x1="-5" y1="-16" x2="5" y2="-16" stroke="#c9a227" strokeWidth="0.8" opacity="0.8" />
            <line x1="-7" y1="-12" x2="7" y2="-12" stroke="#c9a227" strokeWidth="0.8" opacity="0.8" />
            <line x1="-5" y1="-8" x2="5" y2="-8" stroke="#c9a227" strokeWidth="0.8" opacity="0.8" />
            <line x1="0" y1="-23" x2="0" y2="-1" stroke="#c9a227" strokeWidth="0.8" opacity="0.8" />
            <line x1="0" y1="-1" x2="0" y2="20" stroke="#f8f8f3" strokeWidth="2.6" strokeLinecap="round" />
          </g>
          <circle cx="0" cy="4" r="4.2" fill="#d4ec2c" stroke="#0b3b24" strokeWidth="0.8" />
        </g>

        {/* Display Wordmark */}
        <text
          x="96"
          y="46"
          fill={wordmarkFill}
          fontFamily="'Playfair Display', Georgia, serif"
          fontWeight="700"
          fontSize="34"
          letterSpacing="0.5"
        >
          Wimbledon
        </text>
        <line x1="96" y1="56" x2="306" y2="56" stroke="#c9a227" strokeWidth="1.5" />
        <text
          x="96"
          y="74"
          fill={subFill}
          fontFamily="'Plus Jakarta Sans', system-ui, sans-serif"
          fontWeight="600"
          fontSize="12.5"
          letterSpacing="2.4"
        >
          CENTRE COURT
        </text>
      </svg>
    </div>
  );
};
