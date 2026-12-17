export const config = {
  apiUrl: (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:5000',
  chainId: (import.meta.env.VITE_CHAIN_ID as string | undefined) ?? '31337',
  contractAddress: (import.meta.env.VITE_CONTRACT_ADDRESS as string | undefined) ?? '',
};
