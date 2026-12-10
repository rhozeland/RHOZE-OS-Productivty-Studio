/**
 * Visible CoinGecko credit. Put this next to any price the desk shows.
 * The words and the link are the attribution the hackathon asks for.
 */
export const COINGECKO_CREDIT = "Price data by CoinGecko";
export const COINGECKO_CREDIT_URL = "https://www.coingecko.com/";

const CoinGeckoCredit = ({ className = "" }: { className?: string }) => (
  <p className={`text-xs font-medium text-neutral-700 ${className}`.trim()}>
    <a
      href={COINGECKO_CREDIT_URL}
      target="_blank"
      rel="noreferrer"
      className="underline underline-offset-2"
    >
      {COINGECKO_CREDIT}
    </a>
  </p>
);

export default CoinGeckoCredit;

