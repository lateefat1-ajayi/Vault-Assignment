// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.28;

contract TimeLockedVault {
    mapping(address => Deposit) public deposits;

    struct Deposit {
        uint256 amount;
        uint256 lockUntil;
        bool exists;
    }

    event Deposited(address indexed user, uint256 amount, uint256 lockUntil);
    event Withdrawn(address indexed user, uint256 amount);

    function deposit(uint256 lockDuration) external payable {
        require(msg.value > 0, "deposit amount must be greater than 0");
        require(lockDuration > 0, "lock duration must be greater than 0");

        uint256 lockUntil = block.timestamp + lockDuration;
        
        if (deposits[msg.sender].exists) {
            deposits[msg.sender].amount += msg.value;
            if (lockUntil > deposits[msg.sender].lockUntil) {
                deposits[msg.sender].lockUntil = lockUntil;
            }
        } else {
            deposits[msg.sender] = Deposit({
                amount: msg.value,
                lockUntil: lockUntil,
                exists: true
            });
        }

        emit Deposited(msg.sender, msg.value, lockUntil);
    }

    function withdraw() external {
        require(deposits[msg.sender].exists, "no deposit found");
        require(
            block.timestamp >= deposits[msg.sender].lockUntil,
            "lock period has not expired"
        );

        uint256 amount = deposits[msg.sender].amount;
        delete deposits[msg.sender];

        (bool success, ) = payable(msg.sender).call{value: amount}("");
        require(success, "withdrawal failed");

        emit Withdrawn(msg.sender, amount);
    }

    function getDeposit(address user) external view returns (uint256 amount, uint256 lockUntil, bool exists) {
        Deposit memory depositInfo = deposits[user];
        return (depositInfo.amount, depositInfo.lockUntil, depositInfo.exists);
    }

    function canWithdraw(address user) external view returns (bool) {
        if (!deposits[user].exists) {
            return false;
        }
        return block.timestamp >= deposits[user].lockUntil;
    }
}
