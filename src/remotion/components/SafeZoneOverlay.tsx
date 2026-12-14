import React from 'react';
import { AbsoluteFill } from 'remotion';

export const SafeZoneOverlay: React.FC = () => {
  return (
    <AbsoluteFill
      style={{
        pointerEvents: 'none',
        zIndex: 50,
      }}
    >
      {/* Top Reel bar */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: '180px',
          background: 'rgba(225, 29, 37, 0.14)',
          borderBottom: '2px dashed rgba(225, 29, 37, 0.5)',
        }}
      />
      {/* Right action buttons area */}
      <div
        style={{
          position: 'absolute',
          right: 0,
          bottom: '260px',
          width: '150px',
          height: '620px',
          background: 'rgba(225, 29, 37, 0.14)',
          borderLeft: '2px dashed rgba(225, 29, 37, 0.5)',
        }}
      />
      {/* Bottom Reel description / audio bar */}
      <div
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          height: '320px',
          background: 'rgba(225, 29, 37, 0.14)',
          borderTop: '2px dashed rgba(225, 29, 37, 0.5)',
        }}
      />
    </AbsoluteFill>
  );
};
