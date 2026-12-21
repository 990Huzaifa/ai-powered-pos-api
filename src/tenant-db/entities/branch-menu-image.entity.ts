import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';
import { Branch } from './branch.entity';

@Entity({ name: 'branch_menu_images' })
@Index('IDX_branch_menu_images_branchId', ['branch'])
export class BranchMenuImage {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => Branch, { nullable: false, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'branchId' })
    branch: Branch;

    @Column()
    s3Key: string;

    @Column({ type: 'varchar', length: 128, nullable: true })
    mimeType: string | null;

    @Column({ type: 'varchar', length: 255, nullable: true })
    originalName: string | null;

    @Column({ type: 'int', default: 0 })
    sortOrder: number;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
