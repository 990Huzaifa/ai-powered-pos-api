import {
    Column,
    CreateDateColumn,
    Entity,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
    Unique,
} from 'typeorm';
import { SalonBranch } from './salon-branch.entity';
import { User } from './user.entity';

@Entity({ name: 'salon_user_branches' })
@Unique('UQ_salon_user_branches_user_branch', ['user', 'branch'])
export class SalonUserBranch {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'userId' })
    user: User;

    @ManyToOne(() => SalonBranch, { nullable: false, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'branchId' })
    branch: SalonBranch;

    @Column({ default: false })
    isDefault: boolean;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;
}
