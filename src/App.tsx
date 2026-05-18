import Navbar from './components/Navbar';
import NetworkGuard from './components/NetworkGuard';
import OrderBook from './components/Trading/OrderBook';
import TradingForm from './components/Trading/TradingForm';
import MarketSelector from './components/Trading/MarketSelector';
import TradingChart from './components/Trading/TradingChart';
import PositionsPanel from './components/Trading/PositionsPanel';

function App() {
  return (
    <NetworkGuard>
      <div className="app-container">
        <Navbar />
        <MarketSelector />
        <main className="trading-layout">
          <div className="left-column">
            <TradingChart />
            <PositionsPanel />
          </div>
          <OrderBook />
          <TradingForm />
        </main>
      </div>
    </NetworkGuard>
  );
}

export default App;
