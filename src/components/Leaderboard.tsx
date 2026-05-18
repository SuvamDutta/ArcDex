import React from 'react';
import { useStore } from '../store/useStore';
import { Trophy, X } from 'lucide-react';

interface LeaderboardProps {
  onClose: () => void;
}

const mockUsers = [
  { address: '0x8a2...3f1a', profit: 24500.50, roi: 12.5 },
  { address: '0x3c9...9d2b', profit: 18200.00, roi: 8.2 },
  { address: '0x1f5...4e8c', profit: 15400.75, roi: 15.1 },
  { address: '0x9b4...7a6d', profit: 12100.20, roi: 6.4 },
  { address: '0x5e2...1c9f', profit: 8900.00, roi: 9.8 },
];

const Leaderboard: React.FC<LeaderboardProps> = ({ onClose }) => {
  const { address, points, realizedProfit, roi } = useStore();

  // Combine mock users with current user
  const allUsers = [...mockUsers];
  
  // Calculate points for mock users (Profit / ROI)
  const usersWithPoints = allUsers.map(u => ({
    ...u,
    points: u.roi > 0 ? Math.floor(u.profit / u.roi) : 0,
    isCurrentUser: false
  }));

  // Add current user if connected
  if (address) {
    const shortAddress = `${address.substring(0, 5)}...${address.substring(address.length - 4)}`;
    usersWithPoints.push({
      address: shortAddress,
      profit: realizedProfit,
      roi: roi,
      points: points,
      isCurrentUser: true
    });
  }

  // Sort by points descending
  usersWithPoints.sort((a, b) => b.points - a.points);

  return (
    <div className="overlay" style={{ zIndex: 1000 }}>
      <div className="modal" style={{ maxWidth: '600px', padding: '24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
          <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
            <Trophy className="logo-icon" size={24} />
            ARCDex Leaderboard
          </h3>
          <button onClick={onClose} style={{ background: 'transparent', color: 'var(--text-muted)' }}>
            <X size={24} />
          </button>
        </div>

        <p style={{ textAlign: 'left', color: 'var(--text-muted)', fontSize: '14px', marginBottom: '16px' }}>
          Rankings are based on total accumulated points. <br/>
          <strong>Formula:</strong> <code>Points = Total Profit / ROI</code>
        </p>

        <div className="pos-table-wrapper" style={{ maxHeight: '400px', overflowY: 'auto' }}>
          <table className="pos-table">
            <thead>
              <tr>
                <th>Rank</th>
                <th>Trader</th>
                <th>Realized PnL</th>
                <th>ROI</th>
                <th>Points</th>
              </tr>
            </thead>
            <tbody>
              {usersWithPoints.map((user, index) => (
                <tr key={user.address + index} style={user.isCurrentUser ? { backgroundColor: 'var(--accent-blue-bg, rgba(41, 98, 255, 0.1))' } : {}}>
                  <td style={{ fontWeight: 'bold' }}>#{index + 1}</td>
                  <td style={{ fontFamily: 'monospace' }}>
                    {user.address} {user.isCurrentUser && '(You)'}
                  </td>
                  <td className={user.profit >= 0 ? 'positive' : 'negative'}>
                    ${user.profit.toFixed(2)}
                  </td>
                  <td className={user.roi >= 0 ? 'positive' : 'negative'}>
                    {user.roi.toFixed(2)}%
                  </td>
                  <td style={{ color: '#64b5f6', fontWeight: 'bold' }}>
                    {user.points.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default Leaderboard;
