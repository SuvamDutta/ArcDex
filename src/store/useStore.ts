import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { BrowserProvider, parseEther } from 'ethers';

export interface Position {
  id: string;
  market: string;
  type: 'Long' | 'Short';
  margin: number;
  size: number;
  leverage: number;
  entryPrice: number;
  liqPrice: number;
  tpPrice?: number;
  slPrice?: number;
}

interface StoreState {
  address: string | null;
  chainId: number | null;
  activeMarket: string;
  usdcBalance: number;
  points: number;
  volume: number;
  realizedProfit: number;
  roi: number; // percentage
  provider: any | null; // Avoid serializing ethers provider
  positions: Position[];
  currentPrices: Record<string, number>;
  
  setActiveMarket: (market: string) => void;
  setCurrentPrice: (market: string, price: number) => void;
  connectWallet: () => Promise<void>;
  disconnectWallet: () => void;
  checkNetwork: () => Promise<void>;
  depositUSDC: () => Promise<void>;
  openPosition: (type: 'Long' | 'Short', margin: number, leverage: number) => Promise<void>;
  closePosition: (id: string) => void;
  updatePositionTPSL: (id: string, tpPrice?: number, slPrice?: number) => void;
}

export const useStore = create<StoreState>()(
  persist(
    (set, get) => ({
      address: null,
      chainId: null,
      activeMarket: 'BTCUSDT',
      usdcBalance: 0,
      points: 0,
      volume: 0,
      realizedProfit: 0,
      roi: 0,
      provider: null,
      positions: [],
      currentPrices: {},

      setActiveMarket: (market: string) => set({ activeMarket: market }),
      
      setCurrentPrice: (market: string, price: number) => set((state) => {
        const newPrices = { ...state.currentPrices, [market]: price };
        let newPositions = [...state.positions];
        let balanceChange = 0;
        let newVolume = state.volume;
        let newRealizedProfit = state.realizedProfit;

        for (let i = newPositions.length - 1; i >= 0; i--) {
          const pos = newPositions[i];
          if (pos.market !== market) continue;

          let shouldClose = false;
          let isLiquidated = false;

          if (pos.type === 'Long') {
            if (pos.tpPrice && price >= pos.tpPrice) shouldClose = true;
            if (pos.slPrice && price <= pos.slPrice) shouldClose = true;
            if (price <= pos.liqPrice) { shouldClose = true; isLiquidated = true; }
          } else {
            if (pos.tpPrice && price <= pos.tpPrice) shouldClose = true;
            if (pos.slPrice && price >= pos.slPrice) shouldClose = true;
            if (price >= pos.liqPrice) { shouldClose = true; isLiquidated = true; }
          }

          if (shouldClose) {
            const priceDiff = price - pos.entryPrice;
            const pnlPercentage = priceDiff / pos.entryPrice;
            let pnl = pos.type === 'Long' ? pos.size * pnlPercentage : pos.size * -pnlPercentage;

            if (isLiquidated) {
               pnl = -pos.margin; // Lose entire margin on liquidation
            }

            const returnedAmount = Math.max(0, pos.margin + pnl);
            balanceChange += returnedAmount;
            newVolume += pos.size;
            newRealizedProfit += pnl;

            newPositions.splice(i, 1);
            
            // Non-blocking notification
            setTimeout(() => {
              if (isLiquidated) alert(`Position Liquidated! Market: ${pos.market}`);
              else alert(`Position Auto-Closed (TP/SL Hit)! Market: ${pos.market}, PnL: ${pnl.toFixed(2)}`);
            }, 100);
          }
        }

        const newRoi = newVolume > 0 ? (newRealizedProfit / newVolume) * 100 : 0;
        let newPoints = state.points;
        if (newRoi > 0 && newRealizedProfit > 0) {
          newPoints = Math.floor(newRealizedProfit / newRoi);
        }

        return {
          currentPrices: newPrices,
          positions: newPositions,
          usdcBalance: state.usdcBalance + balanceChange,
          volume: newVolume,
          realizedProfit: newRealizedProfit,
          roi: newRoi,
          points: newPoints
        };
      }),

  connectWallet: async () => {
    if (typeof window !== 'undefined' && window.ethereum) {
      try {
        const provider = new BrowserProvider(window.ethereum);
        const accounts = await provider.send('eth_requestAccounts', []);
        const network = await provider.getNetwork();
        
        set({
          address: accounts[0],
          chainId: Number(network.chainId),
          provider,
        });

        // Listen for changes
        window.ethereum.on('chainChanged', (chainId: string) => {
          set({ chainId: parseInt(chainId, 16) });
        });
        window.ethereum.on('accountsChanged', (accounts: string[]) => {
          set({ address: accounts[0] || null });
        });
      } catch (error: any) {
        console.error('Failed to connect wallet:', error);
        if (error.code === 4001) {
          alert('You rejected the connection request.');
        } else {
          alert('Failed to connect wallet. Please try again.');
        }
      }
    } else {
      alert('MetaMask is not installed. Please install it to connect your wallet!');
    }
  },

  disconnectWallet: () => {
    set({ address: null, chainId: null, provider: null });
  },

  checkNetwork: async () => {
    if (typeof window !== 'undefined' && window.ethereum) {
      try {
        await window.ethereum.request({
          method: 'wallet_switchEthereumChain',
          params: [{ chainId: '0x4CEF52' }], // 5042002 in hex
        });
      } catch (switchError: any) {
        if (switchError.code === 4902) {
          try {
            await window.ethereum.request({
              method: 'wallet_addEthereumChain',
              params: [
                {
                  chainId: '0x4CEF52',
                  chainName: 'ARC Network Testnet',
                  rpcUrls: ['https://rpc.testnet.arc.network'],
                  nativeCurrency: {
                    name: 'ETH',
                    symbol: 'ETH',
                    decimals: 18,
                  },
                  blockExplorerUrls: ['https://testnet.arcscan.app'],
                },
              ],
            });
          } catch (addError: any) {
            console.error('Failed to add ARC network:', addError);
            alert(`MetaMask failed to add the network: ${addError.message || 'Unknown error'}`);
          }
        } else if (switchError.code === 4001) {
          console.log('User rejected the switch network request');
        } else {
          console.error('Failed to switch ARC network:', switchError);
          alert(`MetaMask failed to switch network: ${switchError.message || 'Unknown error'}`);
        }
      }
    }
  },

  depositUSDC: async () => {
    const { provider, address } = get();
    if (!provider || !address) {
      alert("Please connect your wallet first");
      return;
    }
    try {
      const signer = await provider.getSigner();
      
      const vaultAddress = "0x000000000000000000000000000000000000dEaD"; 
      
      const tx = await signer.sendTransaction({
        to: vaultAddress,
        value: parseEther("0.001"), 
      });

      alert(`Transaction submitted! Hash: ${tx.hash}\nWaiting for confirmation...`);
      await tx.wait();
      
      set((state) => ({ usdcBalance: state.usdcBalance + 1000 }));
      alert("Deposit successful! 1000 Mock USDC credited to your DEX balance.");
    } catch (error: any) {
      console.error("Deposit failed:", error);
      alert(`Deposit failed: ${error.shortMessage || error.message}`);
    }
  },

  openPosition: async (type, margin, leverage) => {
    const { provider, address, activeMarket, currentPrices, usdcBalance } = get();
    if (!provider || !address) {
      alert("Please connect your wallet first");
      return;
    }
    
    const entryPrice = currentPrices[activeMarket] || 0;
    if (entryPrice === 0) {
      alert("Market price not loaded yet. Please wait.");
      return;
    }
    if (margin > usdcBalance) {
      alert("Insufficient USDC balance.");
      return;
    }

    try {
      const signer = await provider.getSigner();
      const feeVaultAddress = "0x000000000000000000000000000000000000FEE5";
      
      const tx = await signer.sendTransaction({
        to: feeVaultAddress,
        value: parseEther("0.0005"), 
      });

      await tx.wait();

      set((state) => {
        // Check balance again in case it changed while waiting
        if (margin > state.usdcBalance) return state;

        const size = margin * leverage;
        const liqPrice = type === 'Long' 
          ? entryPrice * (1 - (1 / leverage)) 
          : entryPrice * (1 + (1 / leverage));
        
        const newPos: Position = {
          id: Math.random().toString(36).substring(2, 9),
          market: activeMarket,
          type,
          margin,
          size,
          leverage,
          entryPrice,
          liqPrice
        };

        return {
          usdcBalance: state.usdcBalance - margin,
          positions: [...state.positions, newPos],
        };
      });
    } catch (error: any) {
      console.error("Trading fee transaction failed:", error);
      alert(`Trade cancelled: ${error.shortMessage || error.message}`);
    }
  },

  closePosition: (id) => {
    set((state) => {
      const pos = state.positions.find(p => p.id === id);
      if (!pos) return state;

      const currentPrice = state.currentPrices[pos.market] || pos.entryPrice;
      const priceDiff = currentPrice - pos.entryPrice;
      const pnlPercentage = priceDiff / pos.entryPrice;
      
      let pnl = 0;
      if (pos.type === 'Long') {
        pnl = pos.size * pnlPercentage;
      } else {
        pnl = pos.size * -pnlPercentage;
      }

      const returnedAmount = pos.margin + pnl;
      const newVolume = state.volume + pos.size;
      const newRealizedProfit = state.realizedProfit + pnl;
      
      const newRoi = newVolume > 0 ? (newRealizedProfit / newVolume) * 100 : 0;
      
      let newPoints = state.points;
      if (newRoi > 0 && newRealizedProfit > 0) {
        newPoints = Math.floor(newRealizedProfit / newRoi);
      }

      return {
        positions: state.positions.filter(p => p.id !== id),
        usdcBalance: state.usdcBalance + Math.max(0, returnedAmount),
        volume: newVolume,
        realizedProfit: newRealizedProfit,
        roi: newRoi,
        points: newPoints,
      };
    });
  },

  updatePositionTPSL: (id, tpPrice, slPrice) => {
    set((state) => ({
      positions: state.positions.map(p => 
        p.id === id ? { ...p, tpPrice, slPrice } : p
      )
    }));
  }
}), {
  name: 'arcdex-storage',
  partialize: (state) => ({ 
    positions: state.positions, 
    usdcBalance: state.usdcBalance, 
    volume: state.volume, 
    realizedProfit: state.realizedProfit, 
    roi: state.roi, 
    points: state.points 
  }) // We only persist these. Do not persist 'provider' or 'currentPrices'
}));
