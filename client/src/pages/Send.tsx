import { useState, useEffect } from 'react';
import { trpc } from '@/lib/trpc';
import { updateSEO, addStructuredData } from '@/lib/seo';
import { ArrowDownUp, Zap, Shield, TrendingUp, Info, Clock, DollarSign, Check, RefreshCw } from "lucide-react";
import Header from '@/components/Header';
import { toast } from 'sonner';

export default function Send() {
  // SEO optimization
  useEffect(() => {
    updateSEO({
      title: "Send Stablecoins Globally - Instant & 99% Cheaper | Stablecoin Intelligence",
      description: "Send stablecoins to anyone, anywhere in under 1 second. 99% cheaper than traditional FX. Powered by your trading provider.",
      keywords: "send stablecoins, instant transfer, cross-border payments, USDC transfer, USDT send, cheap remittance",
      url: "https://example.com/send",
      type: "website",
    });

    // Add WebApplication structured data
    addStructuredData({
      "@context": "https://schema.org",
      "@type": "WebApplication",
      "name": "Stablecoin Intelligence Send",
      "description": "Send stablecoins globally in under 1 second, 99% cheaper than traditional FX.",
      "url": "https://example.com/send",
      "applicationCategory": "FinanceApplication"
    });
  }, []);

  const [conversionMode, setConversionMode] = useState<'same' | 'different'>('same');
  const [fromToken, setFromToken] = useState("USDC");
  const [toToken, setToToken] = useState("USDT");
  const [fromAmount, setFromAmount] = useState("");
  const [toAmount, setToAmount] = useState("");
  const [recipientAddress, setRecipientAddress] = useState("");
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



  return (
    <div className="min-h-screen bg-white">
      <Header />

      <main className="container py-8 sm:py-12 pt-[53px] sm:pt-[53px]">
        <div className="">
          {/* Header */}
          <div className="mb-8 sm:mb-12">
            <h1 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl xl:text-7xl font-bold mb-3 sm:mb-4 text-gray-900">
              STABLES <span className="text-[#00D26A]">SEND</span>
            </h1>
            <p className="text-sm sm:text-base md:text-lg lg:text-xl text-gray-600 max-w-3xl">
              Send stablecoins instantly with no hidden fees
            </p>
          </div>

          <div className="grid lg:grid-cols-3 gap-6 sm:gap-8">
            {/* Trading Interface */}
            <div className="lg:col-span-2 space-y-6 sm:space-y-8">
              {/* Main Swap Card */}
              <div className="rounded-none border border-black bg-white p-4 sm:p-6 md:p-8 shadow-none transition-all duration-300 hover:shadow-[8px_8px_0_0_rgba(0,0,0,1)] hover:translate-x-[-4px] hover:translate-y-[-4px]">
                <h2 className="text-xl sm:text-2xl font-bold text-gray-900 mb-2">Send Stablecoins</h2>
                <p className="text-sm sm:text-base text-gray-600 mb-6 sm:mb-8">Send stablecoins instantly with minimal fees.</p>

                {/* Conversion Mode Toggle */}
                <div className="flex gap-2 mb-6 sm:mb-8 p-1 bg-gray-100 border border-black rounded-none">
                  <button
                    onClick={() => setConversionMode('same')}
                    className={`flex-1 px-4 py-2 text-sm font-semibold transition-all ${
                      conversionMode === 'same'
                        ? 'bg-gray-900 text-white border border-black'
                        : 'bg-transparent text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    Send Same Currency
                  </button>
                  <button
                    onClick={() => setConversionMode('different')}
                    className={`flex-1 px-4 py-2 text-sm font-semibold transition-all ${
                      conversionMode === 'different'
                        ? 'bg-gray-900 text-white border border-black'
                        : 'bg-transparent text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    Send Different Currency
                  </button>
                </div>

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

                  {/* To Token (only show in different currency mode) */}
                  {conversionMode === 'different' && (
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
                          className="flex-1 px-2 sm:px-3 md:px-4 py-2 sm:py-3 text-sm sm:text-base md:text-lg rounded-none border border-black bg-gray-50 text-right text-gray-900 font-mono focus:outline-none transition-all"
                        />
                      </div>
                      <div className="flex justify-between text-xs text-gray-500">
                        <span>Balance: {tokens.find(t => t.symbol === toToken)?.balance || "0.00"}</span>
                        <span>${tokens.find(t => t.symbol === toToken)?.price.toFixed(4)}</span>
                      </div>
                    </div>
                  )}

                  {/* Recipient Wallet Address */}
                  <RecipientAddressField value={recipientAddress} onChange={setRecipientAddress} />

                  {/* Transfer Details */}
                  <div className="rounded-none bg-gray-50 border border-black p-4 sm:p-6 space-y-2 sm:space-y-3">
                    {conversionMode === 'different' && (
                      <>
                        <div className="flex justify-between text-xs sm:text-sm">
                          <span className="text-gray-600">Conversion Rate</span>
                          <span className="text-gray-900 font-semibold">
                            1 {fromToken} = {((tokens.find(t => t.symbol === fromToken)?.price || 1) / (tokens.find(t => t.symbol === toToken)?.price || 1)).toFixed(6)} {toToken}
                          </span>
                        </div>
                        <div className="flex justify-between text-xs sm:text-sm">
                          <span className="text-gray-600">FX Savings vs Banks</span>
                          <span className="text-[#00D26A] font-semibold">~$0.50 per $100</span>
                        </div>
                      </>
                    )}
                    <div className="flex justify-between text-xs sm:text-sm">
                      <span className="text-gray-600">Fees</span>
                      <span className="text-gray-900 font-semibold">~ less than $0.01</span>
                    </div>

                    <div className="flex justify-between text-xs sm:text-sm">
                      <span className="text-gray-600">Received</span>
                      <span className="text-gray-900 font-semibold">Instantly</span>
                    </div>
                  </div>

                  {/* Execute Button */}
                  <button
                    disabled={!fromAmount || parseFloat(fromAmount) <= 0}
                    onClick={() => toast.info("Coming soon! Send integration launching soon.")}
                    className="w-full px-6 sm:px-8 py-4 sm:py-5 bg-gray-900 text-white font-bold rounded-none border border-black hover:bg-gray-800 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 text-base sm:text-lg"
                  >
                    <Zap className="h-4 w-4 sm:h-5 sm:w-5" />
                    Send
                  </button>

                  <p className="text-xs text-center text-gray-500 mt-4">No hidden fees, only the best live rates</p>
                </div>
              </div>

              {/* Recent Trades */}
              <div className="rounded-none border border-black bg-white p-4 sm:p-6 md:p-8 shadow-none transition-all duration-300 hover:shadow-[8px_8px_0_0_rgba(0,0,0,1)] hover:translate-x-[-4px] hover:translate-y-[-4px]">
                <h2 className="text-xl sm:text-2xl font-bold text-gray-900 mb-2">Your Recent Transactions</h2>
                <p className="text-sm sm:text-base text-gray-600 mb-6 sm:mb-8">Transaction history and performance</p>

                <div className="text-center py-8 sm:py-12">
                  <DollarSign className="h-12 w-12 sm:h-16 sm:w-16 mx-auto mb-3 sm:mb-4 text-gray-300" />
                  <p className="text-sm sm:text-base text-gray-600 font-medium mb-1">No transactions yet</p>
                  <p className="text-xs sm:text-sm text-gray-500">Your completed sends will appear here</p>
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
                      <h4 className="font-bold text-sm sm:text-base text-gray-900 mb-1">Zero Gas Fees</h4>
                      <p className="text-xs sm:text-sm text-gray-600">
                        Save on costs with no gas fees
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-3 sm:gap-4">
                    <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-gray-50 border border-black flex items-center justify-center flex-shrink-0">
                      <TrendingUp className="h-4 w-4 sm:h-5 sm:w-5 text-gray-900" />
                    </div>
                    <div>
                      <h4 className="font-bold text-sm sm:text-base text-gray-900 mb-1">No FX Fees</h4>
                      <p className="text-xs sm:text-sm text-gray-600">
                        Save up to 500x on FX fees compared to traditional banks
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
                <h3 className="text-lg sm:text-xl font-bold text-gray-900 mb-4 sm:mb-6">Supported Stablecoins</h3>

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

function RecipientAddressField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const trimmed = value.trim();
  const { data: validation } = trpc.send.validate.useQuery(
    { address: trimmed },
    { enabled: trimmed.length > 0, staleTime: 30_000 }
  );
  const status =
    trimmed.length === 0 ? "idle"
      : validation?.ok ? "ok"
      : "bad";

  return (
    <div className="space-y-2">
      <label className="text-xs sm:text-sm font-semibold text-gray-700 uppercase tracking-wide">Recipient Wallet Address</label>
      <input
        type="text"
        placeholder="0x... or Solana address"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full px-2 sm:px-3 md:px-4 py-2 sm:py-3 text-sm sm:text-base rounded-none border bg-white text-gray-900 font-mono focus:outline-none focus:shadow-[4px_4px_0_0_rgba(0,0,0,1)] transition-all ${
          status === "bad" ? "border-red-600" : "border-black"
        }`}
        style={{ fontSize: "16px" }}
      />
      {status === "ok" && validation && (
        <p className="text-[11px] uppercase tracking-widest text-[#00D26A] font-bold">
          Looks like a valid {validation.chain.toUpperCase()} address
        </p>
      )}
      {status === "bad" && validation?.reason && (
        <p className="text-[11px] uppercase tracking-widest text-red-600 font-bold">
          {validation.reason}
        </p>
      )}
    </div>
  );
}
