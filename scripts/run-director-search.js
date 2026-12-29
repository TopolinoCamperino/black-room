#!/usr/bin/env node

// Script per eseguire automaticamente la ricerca dei registi
const DirectorSearchTool = require('./director-search-tool.js');

async function main() {
    console.log('🎬 Director Search Tool - Auto Execution');
    console.log('==========================================\n');
    
    try {
        const searchTool = new DirectorSearchTool();
        // API key is already configured in the DirectorSearchTool constructor
        
        console.log('🚀 Starting automatic search for all directors...');
        console.log(`📋 Total directors to search: ${searchTool.directorsList.length}`);
        console.log('⏱️  This may take several minutes due to API rate limits...\n');
        
        await searchTool.searchAndSaveDirectors();
        
        console.log('\n✅ Search completed successfully!');
        console.log('📁 Database file has been updated with all director data.');
        
    } catch (error) {
        console.error('❌ Error during search:', error);
        process.exit(1);
    }
}

// Run the script
main(); 