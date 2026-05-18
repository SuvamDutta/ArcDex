import React, { useEffect, useRef, useState } from 'react';
import { createChart, CandlestickSeries } from 'lightweight-charts';
import { useStore } from '../../store/useStore';

const TradingChart: React.FC = () => {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartInstanceRef = useRef<any>(null);
  const candlestickSeriesRef = useRef<any>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const priceLinesRef = useRef<any[]>([]);
  const { activeMarket, positions } = useStore();
  const [currentPrice, setCurrentPrice] = useState<string>('0.00');
  const [priceChange, setPriceChange] = useState<string>('+0.00%');
  const [isPositive, setIsPositive] = useState(true);

  useEffect(() => {
    if (!chartContainerRef.current) return;

    // Create Chart
    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { type: 'solid' as any, color: 'transparent' },
        textColor: '#848e9c',
      },
      grid: {
        vertLines: { color: 'rgba(43, 49, 57, 0.5)' },
        horzLines: { color: 'rgba(43, 49, 57, 0.5)' },
      },
      width: chartContainerRef.current.clientWidth || 400,
      height: chartContainerRef.current.clientHeight || 300,
      timeScale: {
        timeVisible: true,
        secondsVisible: false,
      },
      rightPriceScale: {
        borderVisible: false,
      }
    });

    const candlestickSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#0ecb81',
      downColor: '#f6465d',
      borderVisible: false,
      wickUpColor: '#0ecb81',
      wickDownColor: '#f6465d',
    });

    chartInstanceRef.current = chart;
    candlestickSeriesRef.current = candlestickSeries;

    let isMounted = true;

    // Fetch Historical Binance Klines
    const fetchKlines = async () => {
      try {
        const res = await fetch(`https://api.binance.com/api/v3/klines?symbol=${activeMarket}&interval=1m&limit=100`);
        const data = await res.json();
        
        if (!isMounted) return;

        let firstClose = 0;

        const formattedData = data.map((d: any) => {
          const closePrice = parseFloat(d[4]);
          if (firstClose === 0) firstClose = closePrice;
          return {
            time: (d[0] / 1000) as any,
            open: parseFloat(d[1]),
            high: parseFloat(d[2]),
            low: parseFloat(d[3]),
            close: closePrice,
          };
        });

        candlestickSeries.setData(formattedData);

        if (formattedData.length > 0) {
          const latest = formattedData[formattedData.length - 1];
          const first = formattedData[0];
          
          setCurrentPrice(latest.close.toFixed(2));
          useStore.getState().setCurrentPrice(activeMarket, latest.close);
          
          const change = ((latest.close - first.close) / first.close) * 100;
          setIsPositive(change >= 0);
          setPriceChange(`${change >= 0 ? '+' : ''}${change.toFixed(2)}%`);
        }

        // Initialize Live WebSocket Stream
        const ws = new WebSocket(`wss://stream.binance.com:9443/ws/${activeMarket.toLowerCase()}@kline_1m`);
        
        ws.onmessage = (event) => {
          if (!isMounted) return;
          const message = JSON.parse(event.data);
          const kline = message.k;
          
          const liveCandle = {
            time: (kline.t / 1000) as any,
            open: parseFloat(kline.o),
            high: parseFloat(kline.h),
            low: parseFloat(kline.l),
            close: parseFloat(kline.c),
          };

          // Update chart
          candlestickSeries.update(liveCandle);

          // Update top bar price and store price
          setCurrentPrice(liveCandle.close.toFixed(2));
          useStore.getState().setCurrentPrice(activeMarket, liveCandle.close);

          // Update percentage change
          if (firstClose > 0) {
             const change = ((liveCandle.close - firstClose) / firstClose) * 100;
             setIsPositive(change >= 0);
             setPriceChange(`${change >= 0 ? '+' : ''}${change.toFixed(2)}%`);
          }
        };

        wsRef.current = ws;

      } catch (err) {
        console.error('Failed to fetch klines for chart', err);
      }
    };

    fetchKlines();

    const handleResize = () => {
      if (chartContainerRef.current) {
        chart.applyOptions({
          width: chartContainerRef.current.clientWidth,
          height: chartContainerRef.current.clientHeight,
        });
      }
    };

    window.addEventListener('resize', handleResize);

    return () => {
      isMounted = false;
      window.removeEventListener('resize', handleResize);
      chart.remove();
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, [activeMarket]);

  useEffect(() => {
    if (!candlestickSeriesRef.current) return;
    const series = candlestickSeriesRef.current;

    // Remove old lines
    priceLinesRef.current.forEach(line => {
      try { series.removePriceLine(line); } catch (e) {}
    });
    priceLinesRef.current = [];

    // Add new lines
    positions.filter(p => p.market === activeMarket).forEach(pos => {
      if (pos.tpPrice) {
        priceLinesRef.current.push(series.createPriceLine({
          price: pos.tpPrice,
          color: '#0ecb81',
          lineWidth: 2,
          lineStyle: 2,
          axisLabelVisible: true,
          title: 'TP',
        }));
      }

      if (pos.slPrice) {
        priceLinesRef.current.push(series.createPriceLine({
          price: pos.slPrice,
          color: '#f6465d',
          lineWidth: 2,
          lineStyle: 2,
          axisLabelVisible: true,
          title: 'SL',
        }));
      }

      if (pos.liqPrice) {
        priceLinesRef.current.push(series.createPriceLine({
          price: pos.liqPrice,
          color: '#ff9800',
          lineWidth: 2,
          lineStyle: 2,
          axisLabelVisible: true,
          title: 'LIQ',
        }));
      }
    });
  }, [positions, activeMarket]);

  return (
    <div className="chart-wrapper">
      <div className="chart-header">
        <h2>{activeMarket}</h2>
        <span className={`price ${isPositive ? 'positive' : 'negative'}`}>${currentPrice}</span>
        <span className={`change ${isPositive ? 'positive' : 'negative'}`}>{priceChange}</span>
      </div>
      <div 
        ref={chartContainerRef} 
        style={{ flex: 1, width: '100%', height: '100%', position: 'relative' }} 
      />
    </div>
  );
};

export default TradingChart;
