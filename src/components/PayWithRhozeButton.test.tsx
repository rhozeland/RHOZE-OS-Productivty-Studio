import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Keypair } from "@solana/web3.js";
import PayWithRhozeButton from "./PayWithRhozeButton";

const mocks = vi.hoisted(() => ({
  wallet: { publicKey: null as any, sendTransaction: vi.fn(), connected: true },
  setVisible: vi.fn(),
  rpc: vi.fn(),
  invoke: vi.fn(),
  getConnection: vi.fn(),
  getSolanaConfig: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock("@solana/wallet-adapter-react", () => ({
  useWallet: () => mocks.wallet,
}));
vi.mock("@solana/wallet-adapter-react-ui", () => ({
  useWalletModal: () => ({ setVisible: mocks.setVisible }),
}));
vi.mock("@solana/web3.js", async () => {
  const actual = await vi.importActual<typeof import("@solana/web3.js")>("@solana/web3.js");
  class TestTransaction {
    instructions: unknown[] = [];
    recentBlockhash?: string;
    lastValidBlockHeight?: number;
    feePayer?: InstanceType<typeof actual.PublicKey>;
    add(instruction: unknown) {
      this.instructions.push(instruction);
      return this;
    }
  }
  return { ...actual, Transaction: TestTransaction };
});
vi.mock("@solana/spl-token", async () => {
  const { PublicKey } = await vi.importActual<typeof import("@solana/web3.js")>("@solana/web3.js");
  const account = PublicKey.unique();
  return {
    getAssociatedTokenAddressSync: () => account,
    createAssociatedTokenAccountInstruction: () => ({ kind: "create-ata" }),
    createTransferInstruction: () => ({ kind: "token-transfer" }),
  };
});
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: mocks.rpc,
    functions: { invoke: mocks.invoke },
  },
}));
vi.mock("@/lib/solana", () => ({ getConnection: mocks.getConnection }));
vi.mock("@/lib/solana-config", () => ({ getSolanaConfig: mocks.getSolanaConfig }));
vi.mock("sonner", () => ({
  toast: { error: mocks.toastError, success: mocks.toastSuccess },
}));

describe("PayWithRhozeButton", () => {
  let wallet: Keypair;
  let connection: {
    getAccountInfo: ReturnType<typeof vi.fn>;
    getLatestBlockhash: ReturnType<typeof vi.fn>;
    confirmTransaction: ReturnType<typeof vi.fn>;
  };

  const renderButton = (props: Partial<React.ComponentProps<typeof PayWithRhozeButton>> = {}) =>
    render(
      <PayWithRhozeButton
        tokenAmount={25}
        description="Test purchase"
        onVerificationPending={props.onVerificationPending}
        retrySignature={props.retrySignature}
      />,
    );

  beforeEach(() => {
    vi.clearAllMocks();
    wallet = Keypair.generate();
    mocks.wallet.publicKey = wallet.publicKey;
    mocks.wallet.connected = true;
    mocks.rpc.mockResolvedValue({
      data: [{ wallet_address: wallet.publicKey.toBase58() }],
      error: null,
    });
    mocks.invoke.mockResolvedValue({ data: { credits_added: 10 }, error: null });
    mocks.getSolanaConfig.mockReturnValue({
      rhozePaymentsEnabled: true,
      rhozeMint: Keypair.generate().publicKey.toBase58(),
      treasuryAddress: Keypair.generate().publicKey.toBase58(),
      tokenProgramId: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
      rhozeDecimals: 6,
    });
    connection = {
      getAccountInfo: vi.fn().mockResolvedValue(null),
      getLatestBlockhash: vi.fn().mockResolvedValue({
        blockhash: Keypair.generate().publicKey.toBase58(),
        lastValidBlockHeight: 123,
      }),
      confirmTransaction: vi.fn().mockResolvedValue({ value: { err: null } }),
    };
    mocks.getConnection.mockReturnValue(connection);
    mocks.wallet.sendTransaction.mockResolvedValue("submitted-signature");
  });

  it("shows wallet cancellation when the user rejects and skips verification", async () => {
    mocks.wallet.sendTransaction.mockRejectedValue(new Error("User rejected the request"));
    renderButton();

    fireEvent.click(screen.getByRole("button", { name: /pay 25 \$rhoze/i }));

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith("Transaction cancelled"));
    expect(mocks.invoke).not.toHaveBeenCalled();
  });

  it("surfaces insufficient funds errors from transaction submission", async () => {
    mocks.wallet.sendTransaction.mockRejectedValue(new Error("insufficient funds for transaction"));
    renderButton();

    fireEvent.click(screen.getByRole("button", { name: /pay 25 \$rhoze/i }));

    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith("insufficient funds for transaction"),
    );
    expect(mocks.invoke).not.toHaveBeenCalled();
  });

  it("does not verify a transaction when confirmation fails", async () => {
    connection.confirmTransaction.mockRejectedValue(new Error("confirmation failed"));
    renderButton();

    fireEvent.click(screen.getByRole("button", { name: /pay 25 \$rhoze/i }));

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith("confirmation failed"));
    expect(mocks.invoke).not.toHaveBeenCalled();
  });

  it("preserves the submitted signature when backend verification fails", async () => {
    mocks.invoke.mockResolvedValue({ data: null, error: new Error("verification unavailable") });
    const onVerificationPending = vi.fn();
    renderButton({ onVerificationPending });

    fireEvent.click(screen.getByRole("button", { name: /pay 25 \$rhoze/i }));

    await waitFor(() => expect(onVerificationPending).toHaveBeenCalledWith("submitted-signature"));
    expect(mocks.toastError).toHaveBeenCalledWith("verification unavailable");
  });

  it("retries verification with the existing signature without submitting again", async () => {
    renderButton({ retrySignature: "existing-signature" });

    fireEvent.click(screen.getByRole("button", { name: /pay 25 \$rhoze/i }));

    await waitFor(() => expect(mocks.invoke).toHaveBeenCalledWith(
      "verify-rhoze-payment",
      expect.objectContaining({
        body: expect.objectContaining({ signature: "existing-signature" }),
      }),
    ));
    expect(mocks.wallet.sendTransaction).not.toHaveBeenCalled();
    expect(connection.getLatestBlockhash).not.toHaveBeenCalled();
  });
});
