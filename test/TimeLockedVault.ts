import { expect } from "chai";
import { network } from "hardhat";

const { ethers } = await network.connect();

// Helper to move time forward in the blockchain
async function increaseTime(seconds: number) {
  await ethers.provider.send("evm_increaseTime", [seconds]);
  await ethers.provider.send("evm_mine", []);
}

describe("TimeLockedVault", function () {
  let vault: any;
  let user1: any;
  let user2: any;
  let user3: any;

  beforeEach(async function () {
    // Get test accounts and deploy fresh contract for each test
    [user1, user2, user3] = await ethers.getSigners();
    vault = await ethers.deployContract("TimeLockedVault");
  });

  describe("Deposit", function () {
    it("Should allow a user to deposit ETH with a lock duration", async function () {
      const depositAmount = ethers.parseEther("1.0");
      const lockDuration = 3600; // 1 hour in seconds

      // User deposits 1 ETH locked for 1 hour
      await vault.connect(user1).deposit(lockDuration, { value: depositAmount });

      // Check that deposit was recorded correctly
      const depositInfo = await vault.getDeposit(user1.address);
      expect(depositInfo[0]).to.equal(depositAmount);
      expect(depositInfo[2]).to.be.true;
    });

    it("Should reject deposit with zero amount", async function () {
      const lockDuration = 3600;
      await expect(
        vault.connect(user1).deposit(lockDuration, { value: 0 })
      ).to.be.revertedWith("deposit amount must be greater than 0");
    });

    it("Should reject deposit with zero lock duration", async function () {
      const depositAmount = ethers.parseEther("1.0");
      await expect(
        vault.connect(user1).deposit(0, { value: depositAmount })
      ).to.be.revertedWith("lock duration must be greater than 0");
    });

    it("Should allow multiple deposits from the same user", async function () {
      const depositAmount1 = ethers.parseEther("1.0");
      const depositAmount2 = ethers.parseEther("2.0");
      const lockDuration1 = 3600;
      const lockDuration2 = 7200;

      // First deposit
      await vault.connect(user1).deposit(lockDuration1, { value: depositAmount1 });
      await increaseTime(100);
      // Second deposit - amounts should add up
      await vault.connect(user1).deposit(lockDuration2, { value: depositAmount2 });

      const depositInfo = await vault.getDeposit(user1.address);
      expect(depositInfo[0]).to.equal(depositAmount1 + depositAmount2);
    });
  });

  describe("Withdraw", function () {
    it("Should allow withdrawal after lock period expires", async function () {
      const depositAmount = ethers.parseEther("1.5");
      const lockDuration = 3600;

      await vault.connect(user1).deposit(lockDuration, { value: depositAmount });
      // Fast forward past lock period
      await increaseTime(lockDuration + 1);

      // Withdraw funds
      await vault.connect(user1).withdraw();

      // Check that deposit is cleared after withdrawal
      const depositInfo = await vault.getDeposit(user1.address);
      expect(depositInfo[2]).to.be.false;
    });

    it("Should reject withdrawal before lock period expires", async function () {
      const depositAmount = ethers.parseEther("1.0");
      const lockDuration = 3600;

      await vault.connect(user1).deposit(lockDuration, { value: depositAmount });

      // Try to withdraw immediately - should fail
      await expect(
        vault.connect(user1).withdraw()
      ).to.be.revertedWith("lock period has not expired");

      // Try to withdraw after half the time - should still fail
      await increaseTime(1800);
      await expect(
        vault.connect(user1).withdraw()
      ).to.be.revertedWith("lock period has not expired");
    });

    it("Should reject withdrawal if user has no deposit", async function () {
      await expect(
        vault.connect(user1).withdraw()
      ).to.be.revertedWith("no deposit found");
    });

    it("Should allow multiple users to deposit and withdraw independently", async function () {
      const depositAmount1 = ethers.parseEther("1.0");
      const depositAmount2 = ethers.parseEther("2.0");
      const depositAmount3 = ethers.parseEther("0.5");
      const lockDuration1 = 3600; // 1 hour
      const lockDuration2 = 7200; // 2 hours
      const lockDuration3 = 1800; // 30 minutes

      // All three users deposit with different lock times
      await vault.connect(user1).deposit(lockDuration1, { value: depositAmount1 });
      await vault.connect(user2).deposit(lockDuration2, { value: depositAmount2 });
      await vault.connect(user3).deposit(lockDuration3, { value: depositAmount3 });

      // User3's lock expires first (30 min)
      await increaseTime(lockDuration3 + 1);
      await vault.connect(user3).withdraw();

      // User1's lock expires next (1 hour)
      await increaseTime(1800);
      await vault.connect(user1).withdraw();

      // User2's lock is still active (2 hours)
      await expect(
        vault.connect(user2).withdraw()
      ).to.be.revertedWith("lock period has not expired");

      // User2's lock finally expires
      await increaseTime(3600);
      await vault.connect(user2).withdraw();
    });
  });

  describe("View Functions", function () {
    it("Should correctly return deposit information", async function () {
      const depositAmount = ethers.parseEther("1.0");
      const lockDuration = 3600;

      await vault.connect(user1).deposit(lockDuration, { value: depositAmount });

      const depositInfo = await vault.getDeposit(user1.address);
      expect(depositInfo[0]).to.equal(depositAmount);
      expect(depositInfo[2]).to.be.true;
    });

    it("Should return false for canWithdraw before lock expires", async function () {
      const depositAmount = ethers.parseEther("1.0");
      const lockDuration = 3600;

      await vault.connect(user1).deposit(lockDuration, { value: depositAmount });
      expect(await vault.canWithdraw(user1.address)).to.be.false;
    });

    it("Should return true for canWithdraw after lock expires", async function () {
      const depositAmount = ethers.parseEther("1.0");
      const lockDuration = 3600;

      await vault.connect(user1).deposit(lockDuration, { value: depositAmount });
      // Wait for lock to expire
      await increaseTime(lockDuration + 1);
      expect(await vault.canWithdraw(user1.address)).to.be.true;
    });

    it("Should return false for canWithdraw if user has no deposit", async function () {
      expect(await vault.canWithdraw(user1.address)).to.be.false;
    });
  });
});
