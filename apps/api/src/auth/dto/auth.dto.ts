import { ApiProperty } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'owner@salon.com', description: 'Email, phone number, or employee code' })
  @IsString()
  @IsNotEmpty()
  identifier: string;

  @ApiProperty({ example: 'StrongPass1' })
  @IsString()
  @IsNotEmpty()
  password: string;
}

export class RegisterOwnerDto {
  @ApiProperty({ example: 'Soumik Biswas' })
  @IsString()
  @IsNotEmpty()
  @MinLength(2, { message: 'Owner name must be at least 2 characters' })
  @MaxLength(80)
  ownerName: string;

  @ApiProperty({ example: 'Hairmo Studio' })
  @IsString()
  @IsNotEmpty()
  @MinLength(2, { message: 'Shop name must be at least 2 characters' })
  @MaxLength(100)
  shopName: string;

  @ApiProperty({ example: '+919876543210' })
  @IsString()
  @IsNotEmpty()
  @MinLength(7, { message: 'Enter a valid phone number' })
  @MaxLength(20)
  phone: string;

  @ApiProperty({ example: 'owner@salon.com' })
  @IsEmail({}, { message: 'Enter a valid email address' })
  email: string;

  @ApiProperty({ minLength: 8, example: 'StrongPass1' })
  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters' })
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/, {
    message: 'Password must include uppercase, lowercase, and a number',
  })
  password: string;
}

export class ChangePasswordDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  currentPassword: string;

  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8, { message: 'New password must be at least 8 characters' })
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/, {
    message: 'New password must include uppercase, lowercase, and a number',
  })
  newPassword: string;
}
