import { useState, useEffect } from 'react';
import { updateSEO, addStructuredData } from '@/lib/seo';

import { ArrowDownUp, Zap, Shield, TrendingUp, Info, Clock, DollarSign, Check, RefreshCw } from "lucide-react";
import Header from '@/components/Header';
import { toast } from 'sonner';
import { trpc } from '@/lib/trpc';

export default function Swap() {
  // SEO optimization
  useEffect(() => {
    updateSEO({
      title: "Swap Stablecoins with Zero Slippage | Stablecoin Intelligence",
      description: "Swap stablecoins instantly with zero slippage and maker rebates. Powered by your trading provider. Trade USDC, USDT, DAI, and more.",
      keywords: "stablecoin swap, USDC swap, USDT swap, zero slippage, CLOB, crypto exchange",
      url: "https://example.com/swap",
      type: "website",
    });

    // Add WebApplication structured data
    addStructuredData({
      "@context": "https://schema.org",
      "@type": "WebApplication",
      "name": "Stablecoin Intelligence Swap",
      "description": "Swap stablecoins instantly with zero slippage and maker rebates.",
      "url": "https://example.com/swap",
      "applicationCategory": "FinanceApplication",
      "offers": {
        "@type": "Offer",
        "price": "0",
        "priceCurrency": "USD"
      }
    });
  }, []);

  const [fromToken, setFromToken] = useState("USDC");
  const [toToken, setToToken] = useState("USDT");
  const [fromAmount, setFromAmount] = useState("");
  const [toAmount, setToAmount] = useState("");
  const [lastUpdated, setLastUpdated] = useState(3); // seconds ago


  // Mock token list — replace with your provider's supported pairs in production.
  const tokens = [
    { symbol: "USDC", name: "USD Coin", balance: "1,234.56", price: 1.0001 },
    { symbol: "USDT", name: "Tether USD", balance: "0.00", price: 0.9998 },
    { symbol: "DAI", name: "Dai Stablecoin", balance: "0.00", price: 0.9995 },
    { symbol: "BRLC", name: "Brazilian Real Coin", balance: "0.00", price: 0.1921 },
    { symbol: "EUROC", name: "Euro Coin", balance: "0.00", price: 1.0523 },
    { symbol: "XSGD", name: "XSGD", balance: "0.00", price: 0.7456 },
  ];

  const handleSwapTokens = () => {
    const temp = fromToken;
    setFromToken(toToken);
    setToToken(temp);
    setFromAmount(toAmount);
    setToAmount(fromAmount);
  };

  // Live quote from the server. Falls back to the local price table while
  // the request is in flight so the input never sits empty.
  const parsedFromAmount = parseFloat(fromAmount || "0") || 0;
  const { data: liveQuote } = trpc.swap.getQuote.useQuery(
    { fromTicker: fromToken, toTicker: toToken, fromAmount: parsedFromAmount },
    { enabled: parsedFromAmount > 0, staleTime: 60_000 }
  );

  const calculateToAmount = (amount: string) => {
    if (!amount || isNaN(parseFloat(amount))) return "0.00";
    const from = tokens.find(t => t.symbol === fromToken);
    const to = tokens.find(t => t.symbol === toToken);
    if (!from || !to) return "0.00";
    const result = (parseFloat(amount) * from.price) / to.price;
    return result.toFixed(6);
  };

  const handleFromAmountChange = (value: string) => {
    setFromAmount(value);
    setToAmount(calculateToAmount(value));
  };

  useEffect(() => {
    if (liveQuote && parsedFromAmount > 0) {
      setToAmount(liveQuote.toAmount.toFixed(6));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveQuote?.toAmount, liveQuote?.rate, parsedFromAmount]);



  return (
    <div className="min-h-screen bg-white">
      <Header />

      <main className="container py-8 sm:py-12 pt-[53px] sm:pt-[53px]">
        <div className="">
          {/* Header */}
          <div className="mb-8 sm:mb-12">
            <h1 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl xl:text-7xl font-bold mb-3 sm:mb-4 text-gray-900">
              STABLES <span className="text-[#00D26A]">SWAP</span>
            </h1>
            <p className="text-sm sm:text-base md:text-lg lg:text-xl text-gray-600 max-w-3xl">
              Swap at the best live rates with no hidden fees
            </p>
          </div>

          <div className="grid lg:grid-cols-3 gap-6 sm:gap-8">
            {/* Trading Interface */}
            <div className="lg:col-span-2 space-y-6 sm:space-y-8">
              {/* Main Swap Card */}
              <div className="rounded-none border border-black bg-white p-4 sm:p-6 md:p-8 shadow-none transition-all duration-300 hover:shadow-[8px_8px_0_0_rgba(0,0,0,1)] hover:translate-x-[-4px] hover:translate-y-[-4px]">
                <h2 className="text-xl sm:text-2xl font-bold text-gray-900 mb-2">Swap Stablecoins</h2>
                <p className="text-sm sm:text-base text-gray-600 mb-6 sm:mb-8">Get guaranteed rates with instant execution. No slippage, only the best live rates.</p>

                <div className="space-y-4 sm:space-y-6">
                  {/* From Token */}
                  <div className="space-y-3">
                    <label className="text-xs sm:text-sm font-semibold text-gray-700 uppercase tracking-wide">From</label>
                    <div className="flex gap-2 sm:gap-3">
                      <select
                        value={fromToken}
                        onChange={(e) => setFromToken(e.target.value)}
                        className="w-20 sm:w-28 md:w-36 lg:w-[180px] px-2 sm:px-3 md:px-4 py-2 sm:py-3 text-sm sm:text-base rounded-none border border-black bg-white text-gray-900 font-semibold focus:outline-none focus:shadow-[4px_4px_0_0_rgba(0,0,0,1)] transition-all"
                      >
                        {tokens.map(token => (
                          <option key={token.symbol} value={token.symbol}>
                            {token.symbol}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        placeholder="0.00"
                        value={fromAmount}
                        onChange={(e) => handleFromAmountChange(e.target.value)}
                        className="flex-1 px-2 sm:px-3 md:px-4 py-2 sm:py-3 text-sm sm:text-base md:text-lg rounded-none border border-black bg-white text-right text-gray-900 font-mono focus:outline-none focus:shadow-[4px_4px_0_0_rgba(0,0,0,1)] transition-all"
                      />
                    </div>
                    <div className="flex justify-between text-xs text-gray-500">
                      <span>Balance: {tokens.find(t => t.symbol === fromToken)?.balance || "0.00"}</span>
                      <span>${tokens.find(t => t.symbol === fromToken)?.price.toFixed(4)}</span>
                    </div>
                  </div>

                  {/* Swap Direction Button */}
                  <div className="flex justify-center">
                    <button
                      onClick={handleSwapTokens}
                      className="w-10 h-10 sm:w-12 sm:h-12 rounded-none border border-black bg-white hover:bg-gray-50 transition-colors flex items-center justify-center"
                    >
                      <ArrowDownUp className="h-4 w-4 sm:h-5 sm:w-5 text-gray-900" />
                    </button>
                  </div>

                  {/* To Token */}
                  <div className="space-y-3">
                    <label className="text-xs sm:text-sm font-semibold text-gray-700 uppercase tracking-wide">To</label>
                    <div className="flex gap-2 sm:gap-3">
                      <select
                        value={toToken}
                        onChange={(e) => setToToken(e.target.value)}
                        className="w-20 sm:w-28 md:w-36 lg:w-[180px] px-2 sm:px-3 md:px-4 py-2 sm:py-3 text-sm sm:text-base rounded-none border border-black bg-white text-gray-900 font-semibold focus:outline-none focus:shadow-[4px_4px_0_0_rgba(0,0,0,1)] transition-all"
                      >
                        {tokens.map(token => (
                          <option key={token.symbol} value={token.symbol}>
                            {token.symbol}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        placeholder="0.00"
                        value={toAmount}
                        readOnly
                        className="flex-1 px-2 sm:px-3 md:px-4 py-2 sm:py-3 text-sm sm:text-base md:text-lg rounded-none border border-black bg-gray-50 text-right text-gray-900 font-mono"
                      />
                    </div>
                    <div className="flex justify-between text-xs text-gray-500">
                      <span>Balance: {tokens.find(t => t.symbol === toToken)?.balance || "0.00"}</span>
                      <span>${tokens.find(t => t.symbol === toToken)?.price.toFixed(4)}</span>
                    </div>
                  </div>

                  {/* Trade Details */}
                  <div className="rounded-none bg-gray-50 border border-black p-4 sm:p-6 space-y-2 sm:space-y-3">
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs sm:text-sm items-start sm:items-center gap-2">
                        <span className="text-gray-600">Current rate</span>
                        <span className="font-semibold text-gray-900 text-right">
                          1 {fromToken} = {toAmount && fromAmount ? (parseFloat(toAmount) / parseFloat(fromAmount)).toFixed(6) : "0.00"} {toToken}
                        </span>
                      </div>
                      <div className="flex justify-end items-center gap-1 text-[#00D26A] text-xs">
                        <RefreshCw className="w-3 h-3" />
                        <span>Updated {lastUpdated}s ago</span>
                      </div>
                    </div>
                    <div className="flex justify-between text-xs sm:text-sm">
                      <span className="text-gray-600">Fees</span>
                      <span className="font-semibold text-gray-900">~ less than $0.01</span>
                    </div>
                    <div className="flex justify-between text-xs sm:text-sm">
                      <span className="text-gray-600">Get it</span>
                      <span className="font-semibold text-gray-900">Instantly</span>
                    </div>
                  </div>

                  {/* Execute Button */}
                  <button
                    disabled={!fromAmount || parseFloat(fromAmount) <= 0}
                    onClick={() => toast.info("Coming soon! Swap integration launching soon.")}
                    className="w-full px-6 sm:px-8 py-4 sm:py-5 bg-gray-900 text-white font-bold rounded-none border border-black hover:bg-gray-800 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 text-base sm:text-lg"
                  >
                    <Zap className="h-4 w-4 sm:h-5 sm:w-5" />
                    Execute Swap
                  </button>
                </div>
              </div>

              {/* Recent Trades */}
              <div className="rounded-none border border-black bg-white p-4 sm:p-6 md:p-8 shadow-none transition-all duration-300 hover:shadow-[8px_8px_0_0_rgba(0,0,0,1)] hover:translate-x-[-4px] hover:translate-y-[-4px]">
                <h2 className="text-xl sm:text-2xl font-bold text-gray-900 mb-2">Your Recent Trades</h2>
                <p className="text-sm sm:text-base text-gray-600 mb-6 sm:mb-8">Transaction history and performance</p>

                <div className="text-center py-8 sm:py-12">
                  <DollarSign className="h-12 w-12 sm:h-16 sm:w-16 mx-auto mb-3 sm:mb-4 text-gray-300" />
                  <p className="text-sm sm:text-base text-gray-600 font-medium mb-1">No trades yet</p>
                  <p className="text-xs sm:text-sm text-gray-500">Your completed swaps will appear here</p>
                </div>
              </div>
            </div>

            {/* Info Sidebar */}
            <div className="space-y-6 sm:space-y-8">
              {/* Benefits */}
              <div className="rounded-none border border-black bg-white p-4 sm:p-6 md:p-8 shadow-none transition-all duration-300 hover:shadow-[8px_8px_0_0_rgba(0,0,0,1)] hover:translate-x-[-4px] hover:translate-y-[-4px]">
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-[#00D26A] flex items-center justify-center flex-shrink-0">
                    <Zap className="h-5 w-5 sm:h-6 sm:w-6 text-white" />
                  </div>
                  <h3 className="text-xl sm:text-2xl font-bold text-gray-900">Why us?</h3>
                </div>

                <div className="space-y-4 sm:space-y-6">
                  <div className="flex gap-3 sm:gap-4">
                    <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-gray-50 border border-black flex items-center justify-center flex-shrink-0">
                      <Shield className="h-4 w-4 sm:h-5 sm:w-5 text-gray-900" />
                    </div>
                    <div>
                      <h4 className="font-bold text-sm sm:text-base text-gray-900 mb-1">Zero Slippage</h4>
                      <p className="text-xs sm:text-sm text-gray-600">
                        Atomic execution guarantees your exact rate with no price impact
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-3 sm:gap-4">
                    <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-gray-50 border border-black flex items-center justify-center flex-shrink-0">
                      <TrendingUp className="h-4 w-4 sm:h-5 sm:w-5 text-gray-900" />
                    </div>
                    <div>
                      <h4 className="font-bold text-sm sm:text-base text-gray-900 mb-1">Maker Rebates</h4>
                      <p className="text-xs sm:text-sm text-gray-600">
                        Earn +5 bps on every trade as a maker, not a taker
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-3 sm:gap-4">
                    <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-gray-50 border border-black flex items-center justify-center flex-shrink-0">
                      <Clock className="h-4 w-4 sm:h-5 sm:w-5 text-gray-900" />
                    </div>
                    <div>
                      <h4 className="font-bold text-sm sm:text-base text-gray-900 mb-1">Instant Settlement</h4>
                      <p className="text-xs sm:text-sm text-gray-600">
                        Sub-second execution with immediate finality
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Market Stats */}
              <div className="rounded-none border border-black bg-white p-4 sm:p-6 md:p-8 shadow-none transition-all duration-300 hover:shadow-[8px_8px_0_0_rgba(0,0,0,1)] hover:translate-x-[-4px] hover:translate-y-[-4px]">
                <h3 className="text-lg sm:text-xl font-bold text-gray-900 mb-4 sm:mb-6">Market Stats</h3>

                <div className="space-y-3 sm:space-y-4">
                  <div className="p-3 sm:p-4 rounded-none bg-gray-50 border border-black">
                    <div className="text-xs text-gray-500 mb-1 uppercase tracking-wide">24h Volume</div>
                    <div className="text-xl sm:text-2xl font-bold text-gray-900">$847M</div>
                  </div>

                  <div className="p-3 sm:p-4 rounded-none bg-gray-50 border border-black">
                    <div className="text-xs text-gray-500 mb-1 uppercase tracking-wide">Active Pairs</div>
                    <div className="text-xl sm:text-2xl font-bold text-gray-900">127</div>
                  </div>

                  <div className="p-3 sm:p-4 rounded-none bg-gray-50 border border-black">
                    <div className="text-xs text-gray-500 mb-1 uppercase tracking-wide">Total Trades</div>
                    <div className="text-xl sm:text-2xl font-bold text-gray-900">1.2M+</div>
                  </div>
                </div>
              </div>

              {/* Supported Stablecoins */}
              <div className="rounded-none border border-black bg-white p-4 sm:p-6 md:p-8 shadow-none transition-all duration-300 hover:shadow-[8px_8px_0_0_rgba(0,0,0,1)] hover:translate-x-[-4px] hover:translate-y-[-4px]">
                <h3 className="text-lg sm:text-xl font-bold text-gray-900 mb-4 sm:mb-6">Powered by your trading provider</h3>

                <div className="space-y-2 sm:space-y-3">
                  {[
                    'USDC, USDT, DAI, USDS',
                    'EURC, EUROC, EURS',
                    'JPYC, GYEN, XSGD',
                    'BRLC, BRZ, IDRT'
                  ].map((group, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <div className="w-2 h-2 rounded-full bg-[#00D26A] flex-shrink-0" />
                      <span className="text-xs sm:text-sm text-gray-700">{group}</span>
                    </div>
                  ))}
                  <div className="mt-3 sm:mt-4 pt-3 sm:pt-4 border-t border-gray-200">
                    <span className="text-xs text-gray-500">+ 50 more stablecoins</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
